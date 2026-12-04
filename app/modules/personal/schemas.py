"""Khuôn mẫu dữ liệu vào/ra chặt chẽ (chặn trường lạ) cho toàn bộ 9 nhóm API Personal."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import Field

from app.core.schemas import ContractModel, EmailAddressStr
from app.modules.identity.schemas import PaginationMeta
from app.modules.requests.models import ImpactLevel, PriorityLevel, RequestSource, RequestStatus, RequestType


class PersonalRegisterIn(ContractModel):
    """Dữ liệu đăng ký tự phục vụ tài khoản Personal."""

    full_name: str = Field(min_length=2, max_length=200)
    email: EmailAddressStr
    password: str = Field(min_length=12, max_length=256)


class PersonalLoginIn(ContractModel):
    """Dữ liệu đăng nhập Personal không cần mã tổ chức."""

    email: EmailAddressStr
    password: str = Field(min_length=1, max_length=256)


class PersonalRefreshIn(ContractModel):
    """Dữ liệu xoay vòng refresh token Personal."""

    refresh_token: str = Field(min_length=20, max_length=4096)


class PersonalLogoutIn(ContractModel):
    """Dữ liệu đăng xuất phiên Personal."""

    refresh_token: str = Field(min_length=20, max_length=4096)


class PersonalWorkspaceOut(ContractModel):
    """Thông tin không gian làm việc cá nhân."""

    id: str
    name: str
    is_active: bool
    settings: dict[str, Any] = Field(default_factory=dict)


class PersonalMeOut(ContractModel):
    """Hồ sơ tài khoản Personal hiện tại."""

    account_type: str = "PERSONAL"
    user_id: str
    email: EmailAddressStr
    full_name: str
    email_verified: bool
    email_verified_at: datetime | None
    workspace: PersonalWorkspaceOut


class UpdatePersonalWorkspaceIn(ContractModel):
    """Cập nhật tên hoặc cài đặt riêng tư của không gian Personal."""

    full_name: str | None = Field(default=None, min_length=2, max_length=200)
    workspace_name: str | None = Field(default=None, min_length=2, max_length=200)
    settings: dict[str, Any] | None = None


class PersonalMessageOut(ContractModel):
    """Tin nhắn trao đổi riêng tư trong không gian Personal."""

    id: str
    request_id: str
    author_user_id: str | None
    body: str
    message_kind: str
    created_at: datetime


class PersonalTaskOut(ContractModel):
    """Đầu việc cá nhân gắn với một yêu cầu Personal."""

    id: str
    personal_workspace_id: str
    request_id: str
    workflow_run_id: str | None
    title: str
    instructions: str
    status: str
    due_at: datetime | None
    completion_note: str | None
    evidence: dict[str, Any]
    blocked_reason: str | None
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class PersonalRequestOut(ContractModel):
    """Thông tin đầy đủ yêu cầu trong không gian Personal."""

    id: str
    personal_workspace_id: str
    request_number: str
    title: str
    description: str
    sanitized_description: str
    pii_redactions: list[str]
    injection_flags: list[str]
    request_type: str
    source: str
    status: str
    business_outcome: str
    priority: str
    impact: str
    urgency: str
    due_at: datetime | None
    metadata: dict[str, Any]
    created_at: datetime
    updated_at: datetime
    messages: list[PersonalMessageOut] = Field(default_factory=list)
    tasks: list[PersonalTaskOut] = Field(default_factory=list)


class PersonalRequestListResponse(ContractModel):
    items: list[PersonalRequestOut]
    pagination: PaginationMeta


class PersonalCreateRequestIn(ContractModel):
    title: str = Field(min_length=3, max_length=300)
    description: str = Field(min_length=5, max_length=20_000)
    request_type: str = Field(default=RequestType.SERVICE_REQUEST.value, min_length=2, max_length=64)
    source: RequestSource = RequestSource.WEB
    priority: PriorityLevel = PriorityLevel.P3_MEDIUM
    impact: ImpactLevel = ImpactLevel.MEDIUM
    urgency: ImpactLevel = ImpactLevel.MEDIUM
    due_at: datetime | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class PersonalUpdateRequestIn(ContractModel):
    title: str | None = Field(default=None, min_length=3, max_length=300)
    description: str | None = Field(default=None, min_length=5, max_length=20_000)
    status: RequestStatus | None = None
    priority: PriorityLevel | None = None
    due_at: datetime | None = None


class PersonalCreateMessageIn(ContractModel):
    body: str = Field(min_length=1, max_length=10_000)


class PersonalCreateTaskIn(ContractModel):
    title: str = Field(min_length=3, max_length=300)
    instructions: str = Field(default="", max_length=10_000)
    due_at: datetime | None = None


class PersonalCompleteTaskIn(ContractModel):
    completion_note: str = Field(min_length=1, max_length=5_000)
    evidence: dict[str, Any] = Field(default_factory=dict)


class PersonalBlockTaskIn(ContractModel):
    blocked_reason: str = Field(min_length=1, max_length=5_000)


class PersonalTaskListResponse(ContractModel):
    items: list[PersonalTaskOut]
    pagination: PaginationMeta


class PersonalWorkflowValidateIn(ContractModel):
    graph: dict[str, Any]


class PersonalCreateWorkflowIn(ContractModel):
    code: str = Field(min_length=2, max_length=128)
    name: str = Field(min_length=2, max_length=200)
    description: str = Field(default="", max_length=5_000)
    request_type: str = Field(default="SERVICE_REQUEST", min_length=2, max_length=64)
    graph: dict[str, Any]


class PersonalCreateWorkflowVersionIn(ContractModel):
    graph: dict[str, Any]


class PersonalWorkflowVersionOut(ContractModel):
    id: str
    personal_workspace_id: str
    workflow_definition_id: str
    version_number: int
    status: str
    graph: dict[str, Any]
    content_hash: str
    validation_report: dict[str, Any]
    score_summary: dict[str, Any]
    published_at: datetime | None
    created_at: datetime


class PersonalWorkflowOut(ContractModel):
    id: str
    personal_workspace_id: str
    code: str
    name: str
    description: str
    request_type: str
    is_archived: bool
    visibility: str = "PRIVATE"
    created_at: datetime
    updated_at: datetime
    versions: list[PersonalWorkflowVersionOut] = Field(default_factory=list)


class PersonalWorkflowListResponse(ContractModel):
    items: list[PersonalWorkflowOut]
    pagination: PaginationMeta


class PersonalStartRunIn(ContractModel):
    request_id: str = Field(min_length=36, max_length=36)
    workflow_version_id: str = Field(min_length=36, max_length=36)
    trigger_input: dict[str, Any] = Field(default_factory=dict)
    idempotency_key: str | None = Field(default=None, max_length=128)


class PersonalRunControlIn(ContractModel):
    reason: str = Field(default="", max_length=1_000)


class PersonalNodeRunOut(ContractModel):
    id: str
    node_id: str
    node_type: str
    status: str
    attempt: int
    input_summary: dict[str, Any]
    output_summary: dict[str, Any]
    error_class: str | None
    error_message: str | None
    started_at: datetime | None
    finished_at: datetime | None


class PersonalWorkflowRunOut(ContractModel):
    id: str
    personal_workspace_id: str
    request_id: str
    workflow_definition_id: str
    workflow_version_id: str
    workflow_content_hash: str
    temporal_workflow_id: str
    temporal_run_id: str | None
    status: str
    idempotency_key: str | None
    started_by_user_id: str
    started_at: datetime | None
    finished_at: datetime | None
    result_summary: dict[str, Any]
    created_at: datetime
    idempotent_replay: bool = False
    node_runs: list[PersonalNodeRunOut] = Field(default_factory=list)


class PersonalWorkflowRunListResponse(ContractModel):
    items: list[PersonalWorkflowRunOut]
    pagination: PaginationMeta


class PersonalAnalyzeRequestOut(ContractModel):
    analysis_id: str
    request_id: str
    personal_workspace_id: str
    version_number: int
    provider: str
    model: str
    status: str
    decision_summary: str
    structured_output: dict[str, Any]
    confidence_score: float
    created_at: datetime


class PersonalProposeWorkflowIn(ContractModel):
    request_id: str = Field(min_length=36, max_length=36)
    goal: str = Field(default="", max_length=2_000)


class PersonalProposeWorkflowOut(ContractModel):
    request_id: str
    proposed_graph: dict[str, Any]
    validation_report: dict[str, Any]


class PersonalApprovalOut(ContractModel):
    id: str
    personal_workspace_id: str
    request_id: str
    workflow_run_id: str | None
    node_id: str
    action: str
    resource_scope: str
    parameter_hash: str
    risk_level: str
    status: str
    expires_at: datetime
    created_at: datetime


class PersonalApprovalListResponse(ContractModel):
    items: list[PersonalApprovalOut]
    pagination: PaginationMeta


class PersonalDecideApprovalIn(ContractModel):
    decision: Literal["APPROVED", "REJECTED"]
    rationale: str = Field(default="", max_length=2_000)
    expected_parameter_hash: str | None = Field(default=None, max_length=64)


class PersonalCreateMemoryIn(ContractModel):
    title: str = Field(min_length=2, max_length=300)
    content: str = Field(min_length=2, max_length=10_000)
    memory_class: str = Field(default="KNOWLEDGE_MEMORY", max_length=32)
    request_type: str | None = Field(default=None, max_length=64)


class PersonalMemoryOut(ContractModel):
    id: str
    personal_workspace_id: str
    memory_class: str
    title: str
    content: str
    confidence_score: float
    created_at: datetime


class PersonalMemorySearchOut(ContractModel):
    query: str
    items: list[PersonalMemoryOut]


class PersonalHistoryEventOut(ContractModel):
    id: str
    event_type: str
    resource_type: str
    resource_id: str
    summary: str
    metadata: dict[str, Any]
    occurred_at: datetime


class PersonalHistoryResponse(ContractModel):
    personal_workspace_id: str
    items: list[PersonalHistoryEventOut]
    pagination: PaginationMeta


class PersonalDataExportOut(ContractModel):
    id: str
    personal_workspace_id: str
    status: str
    expires_at: datetime
    bundle: dict[str, Any]
    created_at: datetime


class PersonalDeleteRequestIn(ContractModel):
    confirm_phrase: str = Field(min_length=3, max_length=64)


class PersonalDeleteRequestOut(ContractModel):
    personal_workspace_id: str
    workspace_deactivated: bool
    user_account_preserved: bool
    deletion_requested_at: datetime
    scheduled_purge_at: datetime
    message: str
