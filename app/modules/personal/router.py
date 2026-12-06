"""Các tuyến API cho tài khoản và không gian làm việc Personal (9 nhóm thao tác)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Header, Query, Request, Response, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.rate_limit import enforce_auth_rate_limit
from app.db.session import get_db_session
from app.modules.identity.dependencies import get_app_settings
from app.modules.identity.schemas import GenericAcceptedOut, TokenResponse
from app.modules.observability.sse import stream_personal_workflow_run_events
from app.modules.runtime.temporal_client import TemporalRuntimeGateway
from app.modules.workflows.schemas import NodeRegistryResponse
from app.modules.workflows.validator import WorkflowValidationReport

from . import service, workspace_service
from .dependencies import PersonalActor, get_current_personal_actor, require_verified_personal_actor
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
    PersonalDataExportOut,
    PersonalDecideApprovalIn,
    PersonalDeleteRequestIn,
    PersonalDeleteRequestOut,
    PersonalHistoryResponse,
    PersonalLoginIn,
    PersonalLogoutIn,
    PersonalMeOut,
    PersonalMemoryOut,
    PersonalMemorySearchOut,
    PersonalMessageOut,
    PersonalProposeWorkflowIn,
    PersonalProposeWorkflowOut,
    PersonalRefreshIn,
    PersonalRegisterIn,
    PersonalRequestListResponse,
    PersonalRequestOut,
    PersonalRunControlIn,
    PersonalStartRunIn,
    PersonalTaskListResponse,
    PersonalTaskOut,
    PersonalUpdateRequestIn,
    PersonalWorkflowListResponse,
    PersonalWorkflowOut,
    PersonalWorkflowRunListResponse,
    PersonalWorkflowRunOut,
    PersonalWorkflowValidateIn,
    PersonalWorkflowVersionOut,
    UpdatePersonalWorkspaceIn,
)

router = APIRouter(prefix="/api/v1", tags=["Không gian Personal"])


def _get_gateway(request: Request, settings: Settings) -> TemporalRuntimeGateway:
    return getattr(request.app.state, "runtime_gateway", None) or TemporalRuntimeGateway(settings=settings)


# ---------------------------------------------------------------------------
# 1. Personal Auth & Workspace
# ---------------------------------------------------------------------------


@router.post(
    "/auth/personal/register",
    response_model=GenericAcceptedOut,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Tự đăng ký tài khoản Personal và không gian cá nhân",
)
async def register_personal(
    payload: PersonalRegisterIn,
    request: Request,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> GenericAcceptedOut:
    enforce_auth_rate_limit(request, bucket="personal_register", identifier=str(payload.email))
    return await service.register_personal(
        session,
        full_name=payload.full_name,
        email=str(payload.email),
        password=payload.password,
        settings=settings,
    )


@router.post("/auth/personal/login", response_model=TokenResponse, summary="Đăng nhập Personal")
async def login_personal(
    payload: PersonalLoginIn,
    request: Request,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> TokenResponse:
    enforce_auth_rate_limit(request, bucket="personal_login", identifier=str(payload.email))
    return await service.login_personal(
        session,
        email=str(payload.email),
        password=payload.password,
        settings=settings,
    )


@router.post("/auth/personal/refresh", response_model=TokenResponse, summary="Xoay vòng phiên Personal")
async def refresh_personal(
    payload: PersonalRefreshIn,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> TokenResponse:
    return await service.refresh_personal(
        session,
        refresh_token=payload.refresh_token,
        settings=settings,
    )


@router.post(
    "/auth/personal/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Đăng xuất phiên Personal",
)
async def logout_personal(
    payload: PersonalLogoutIn,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> Response:
    await service.logout_personal(session, refresh_token=payload.refresh_token, settings=settings)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/auth/personal/logout-all",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Thu hồi toàn bộ phiên Personal trên mọi thiết bị",
)
async def logout_all_personal(
    actor: PersonalActor = Depends(get_current_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> Response:
    await service.logout_all_personal(session, actor=actor)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/personal/me", response_model=PersonalMeOut, summary="Xem hồ sơ và workspace Personal")
async def read_personal_me(
    actor: PersonalActor = Depends(get_current_personal_actor),
) -> PersonalMeOut:
    return service.personal_actor_to_out(actor)


@router.patch("/personal/workspace", response_model=PersonalMeOut, summary="Cập nhật cài đặt workspace Personal")
async def update_personal_workspace(
    payload: UpdatePersonalWorkspaceIn,
    actor: PersonalActor = Depends(get_current_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalMeOut:
    return await service.update_personal_workspace(session, actor=actor, payload=payload)


# ---------------------------------------------------------------------------
# 2. Personal Requests / Tasks / Messages
# ---------------------------------------------------------------------------


@router.post(
    "/personal/requests",
    response_model=PersonalRequestOut,
    status_code=status.HTTP_201_CREATED,
    summary="Tạo yêu cầu trong không gian Personal",
)
async def create_personal_request(
    payload: PersonalCreateRequestIn,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalRequestOut:
    res, created = await workspace_service.create_personal_request(
        session,
        actor=actor,
        payload=payload,
        idempotency_key=idempotency_key,
    )
    response.status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
    return res


@router.get("/personal/requests", response_model=PersonalRequestListResponse, summary="Danh sách yêu cầu Personal")
async def list_personal_requests(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status"),
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalRequestListResponse:
    return await workspace_service.list_personal_requests(
        session,
        actor=actor,
        page=page,
        page_size=page_size,
        status=status_filter,
    )


@router.get("/personal/requests/{request_id}", response_model=PersonalRequestOut, summary="Chi tiết yêu cầu Personal")
async def get_personal_request(
    request_id: str,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalRequestOut:
    return await workspace_service.get_personal_request_detail(session, actor=actor, request_id=request_id)


@router.patch("/personal/requests/{request_id}", response_model=PersonalRequestOut, summary="Cập nhật yêu cầu Personal")
async def update_personal_request(
    request_id: str,
    payload: PersonalUpdateRequestIn,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalRequestOut:
    return await workspace_service.update_personal_request(
        session,
        actor=actor,
        request_id=request_id,
        payload=payload,
    )


@router.delete(
    "/personal/requests/{request_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Xóa yêu cầu Personal",
)
async def delete_personal_request(
    request_id: str,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> Response:
    await workspace_service.delete_personal_request(session, actor=actor, request_id=request_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/personal/requests/{request_id}/messages",
    response_model=PersonalMessageOut,
    status_code=status.HTTP_201_CREATED,
    summary="Thêm ghi chú/trao đổi vào yêu cầu Personal",
)
async def add_personal_message(
    request_id: str,
    payload: PersonalCreateMessageIn,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalMessageOut:
    return await workspace_service.add_personal_message(
        session,
        actor=actor,
        request_id=request_id,
        payload=payload,
    )


@router.post(
    "/personal/requests/{request_id}/tasks",
    response_model=PersonalTaskOut,
    status_code=status.HTTP_201_CREATED,
    summary="Tạo tác vụ cá nhân",
)
async def create_personal_task(
    request_id: str,
    payload: PersonalCreateTaskIn,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalTaskOut:
    return await workspace_service.create_personal_task(
        session,
        actor=actor,
        request_id=request_id,
        payload=payload,
    )


@router.get("/personal/tasks", response_model=PersonalTaskListResponse, summary="Danh sách tác vụ cá nhân")
async def list_personal_tasks(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status"),
    request_id: str | None = Query(default=None),
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalTaskListResponse:
    return await workspace_service.list_personal_tasks(
        session,
        actor=actor,
        page=page,
        page_size=page_size,
        status=status_filter,
        request_id=request_id,
    )


@router.post("/personal/tasks/{task_id}/claim", response_model=PersonalTaskOut, summary="Nhận xử lý tác vụ cá nhân")
async def claim_personal_task(
    task_id: str,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalTaskOut:
    return await workspace_service.claim_personal_task(session, actor=actor, task_id=task_id)


@router.post("/personal/tasks/{task_id}/complete", response_model=PersonalTaskOut, summary="Hoàn tất tác vụ cá nhân")
async def complete_personal_task(
    task_id: str,
    payload: PersonalCompleteTaskIn,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalTaskOut:
    return await workspace_service.complete_personal_task(
        session,
        actor=actor,
        task_id=task_id,
        payload=payload,
    )


@router.post("/personal/tasks/{task_id}/block", response_model=PersonalTaskOut, summary="Báo vướng tác vụ cá nhân")
async def block_personal_task(
    task_id: str,
    payload: PersonalBlockTaskIn,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalTaskOut:
    return await workspace_service.block_personal_task(
        session,
        actor=actor,
        task_id=task_id,
        payload=payload,
    )


# ---------------------------------------------------------------------------
# 3. Personal Workflows / Runtime / SSE
# ---------------------------------------------------------------------------


@router.get(
    "/personal/workflows/node-types",
    response_model=NodeRegistryResponse,
    summary="Danh mục bước quy trình an toàn được phép trong Personal",
)
async def get_personal_node_types(
    actor: PersonalActor = Depends(require_verified_personal_actor),
) -> NodeRegistryResponse:
    del actor
    return workspace_service.get_personal_node_registry()


@router.post(
    "/personal/workflows/validate",
    response_model=WorkflowValidationReport,
    summary="Kiểm định 7 tầng sơ đồ quy trình Personal",
)
async def validate_personal_workflow(
    payload: PersonalWorkflowValidateIn,
    actor: PersonalActor = Depends(require_verified_personal_actor),
) -> WorkflowValidationReport:
    del actor
    return workspace_service.validate_personal_graph(payload.graph)


@router.post(
    "/personal/workflows",
    response_model=PersonalWorkflowOut,
    status_code=status.HTTP_201_CREATED,
    summary="Tạo quy trình cá nhân",
)
async def create_personal_workflow(
    payload: PersonalCreateWorkflowIn,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalWorkflowOut:
    return await workspace_service.create_personal_workflow(session, actor=actor, payload=payload)


@router.get("/personal/workflows", response_model=PersonalWorkflowListResponse, summary="Danh sách quy trình cá nhân")
async def list_personal_workflows(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalWorkflowListResponse:
    return await workspace_service.list_personal_workflows(
        session,
        actor=actor,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/personal/workflows/{workflow_id}/versions",
    response_model=PersonalWorkflowVersionOut,
    status_code=status.HTTP_201_CREATED,
    summary="Tạo phiên bản mới cho quy trình cá nhân",
)
async def create_personal_workflow_version(
    workflow_id: str,
    payload: PersonalCreateWorkflowVersionIn,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalWorkflowVersionOut:
    return await workspace_service.create_personal_workflow_version(
        session,
        actor=actor,
        workflow_id=workflow_id,
        payload=payload,
    )


@router.post(
    "/personal/workflows/{workflow_id}/versions/{version_id}/publish",
    response_model=PersonalWorkflowVersionOut,
    summary="Ban hành phiên bản quy trình cá nhân",
)
async def publish_personal_workflow_version(
    workflow_id: str,
    version_id: str,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalWorkflowVersionOut:
    return await workspace_service.publish_personal_workflow_version(
        session,
        actor=actor,
        workflow_id=workflow_id,
        version_id=version_id,
    )


@router.post(
    "/personal/workflow-runs",
    response_model=PersonalWorkflowRunOut,
    status_code=status.HTTP_201_CREATED,
    summary="Khởi chạy quy trình trong không gian Personal",
)
async def start_personal_workflow_run(
    payload: PersonalStartRunIn,
    request: Request,
    response: Response,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> PersonalWorkflowRunOut:
    gateway = _get_gateway(request, settings)
    out = await workspace_service.start_personal_workflow_run(
        session,
        actor=actor,
        payload=payload,
        gateway=gateway,
        header_idempotency_key=idempotency_key,
    )
    response.status_code = status.HTTP_200_OK if out.idempotent_replay else status.HTTP_201_CREATED
    return out


@router.get("/personal/workflow-runs", response_model=PersonalWorkflowRunListResponse, summary="Danh sách lượt chạy Personal")
async def list_personal_workflow_runs(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalWorkflowRunListResponse:
    return await workspace_service.list_personal_workflow_runs(
        session,
        actor=actor,
        page=page,
        page_size=page_size,
    )


@router.get("/personal/workflow-runs/{run_id}", response_model=PersonalWorkflowRunOut, summary="Chi tiết lượt chạy Personal")
async def get_personal_workflow_run(
    run_id: str,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalWorkflowRunOut:
    return await workspace_service.get_personal_workflow_run(session, actor=actor, run_id=run_id)


@router.post("/personal/workflow-runs/{run_id}/pause", response_model=PersonalWorkflowRunOut, summary="Tạm dừng lượt chạy Personal")
async def pause_personal_run(
    run_id: str,
    payload: PersonalRunControlIn,
    request: Request,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> PersonalWorkflowRunOut:
    return await workspace_service.control_personal_workflow_run(
        session,
        actor=actor,
        run_id=run_id,
        action="pause",
        reason=payload.reason,
        gateway=_get_gateway(request, settings),
    )


@router.post("/personal/workflow-runs/{run_id}/resume", response_model=PersonalWorkflowRunOut, summary="Tiếp tục lượt chạy Personal")
async def resume_personal_run(
    run_id: str,
    payload: PersonalRunControlIn,
    request: Request,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> PersonalWorkflowRunOut:
    return await workspace_service.control_personal_workflow_run(
        session,
        actor=actor,
        run_id=run_id,
        action="resume",
        reason=payload.reason,
        gateway=_get_gateway(request, settings),
    )


@router.post("/personal/workflow-runs/{run_id}/cancel", response_model=PersonalWorkflowRunOut, summary="Hủy lượt chạy Personal")
async def cancel_personal_run(
    run_id: str,
    payload: PersonalRunControlIn,
    request: Request,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> PersonalWorkflowRunOut:
    return await workspace_service.control_personal_workflow_run(
        session,
        actor=actor,
        run_id=run_id,
        action="cancel",
        reason=payload.reason,
        gateway=_get_gateway(request, settings),
    )


@router.get("/personal/workflow-runs/{run_id}/events", summary="Luồng SSE tiến độ lượt chạy Personal")
async def stream_personal_run_events(
    run_id: str,
    once: bool = Query(default=False),
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> StreamingResponse:
    # Kiểm tra quyền sở hữu trước khi mở luồng SSE (trả 404 nếu không thuộc workspace)
    await workspace_service.get_personal_workflow_run(session, actor=actor, run_id=run_id)
    generator = stream_personal_workflow_run_events(
        session,
        personal_workspace_id=actor.workspace_id,
        run_id=run_id,
        once=once,
    )
    return StreamingResponse(
        generator,
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# ---------------------------------------------------------------------------
# 4. Personal AI / Governance / Memory
# ---------------------------------------------------------------------------


@router.post(
    "/personal/requests/{request_id}/analyze",
    response_model=PersonalAnalyzeRequestOut,
    summary="Phân tích yêu cầu Personal bằng AI",
)
async def analyze_personal_request(
    request_id: str,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> PersonalAnalyzeRequestOut:
    return await workspace_service.analyze_personal_request(
        session,
        actor=actor,
        request_id=request_id,
        settings=settings,
    )


@router.post(
    "/personal/workflows/propose",
    response_model=PersonalProposeWorkflowOut,
    summary="Đề xuất sơ đồ quy trình cho yêu cầu Personal",
)
async def propose_personal_workflow(
    payload: PersonalProposeWorkflowIn,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalProposeWorkflowOut:
    return await workspace_service.propose_personal_workflow(session, actor=actor, payload=payload)


@router.get("/personal/approvals", response_model=PersonalApprovalListResponse, summary="Danh sách yêu cầu xác nhận Personal")
async def list_personal_approvals(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status"),
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalApprovalListResponse:
    return await workspace_service.list_personal_approvals(
        session,
        actor=actor,
        page=page,
        page_size=page_size,
        status=status_filter,
    )


@router.post(
    "/personal/approvals/{approval_id}/decide",
    response_model=PersonalApprovalOut,
    summary="Xác nhận hoặc từ chối hành động rủi ro trong Personal",
)
async def decide_personal_approval(
    approval_id: str,
    payload: PersonalDecideApprovalIn,
    request: Request,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> PersonalApprovalOut:
    return await workspace_service.decide_personal_approval(
        session,
        actor=actor,
        approval_id=approval_id,
        payload=payload,
        gateway=_get_gateway(request, settings),
    )


@router.post(
    "/personal/memory",
    response_model=PersonalMemoryOut,
    status_code=status.HTTP_201_CREATED,
    summary="Lưu mục ghi nhớ tri thức riêng tư Personal",
)
async def create_personal_memory(
    payload: PersonalCreateMemoryIn,
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalMemoryOut:
    return await workspace_service.create_personal_memory_item(session, actor=actor, payload=payload)


@router.get("/personal/memory/search", response_model=PersonalMemorySearchOut, summary="Tìm kiếm bộ nhớ tri thức Personal")
async def search_personal_memory(
    q: str = Query(min_length=1, max_length=500),
    top_k: int = Query(default=5, ge=1, le=20),
    actor: PersonalActor = Depends(require_verified_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalMemorySearchOut:
    return await workspace_service.search_personal_memory(session, actor=actor, query=q, top_k=top_k)


# ---------------------------------------------------------------------------
# 5. Personal History & Account Privacy
# ---------------------------------------------------------------------------


@router.get("/personal/history", response_model=PersonalHistoryResponse, summary="Lịch sử hoạt động cá nhân")
async def list_personal_history(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    actor: PersonalActor = Depends(get_current_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalHistoryResponse:
    return await service.list_personal_history(session, actor=actor, page=page, page_size=page_size)


@router.post(
    "/personal/privacy/export",
    response_model=PersonalDataExportOut,
    status_code=status.HTTP_201_CREATED,
    summary="Xuất toàn bộ dữ liệu không gian Personal",
)
async def export_personal_data(
    actor: PersonalActor = Depends(get_current_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalDataExportOut:
    return await service.create_personal_data_export(session, actor=actor)


@router.get(
    "/personal/privacy/exports/{export_id}",
    response_model=PersonalDataExportOut,
    summary="Tải gói dữ liệu đã xuất của Personal",
)
async def get_personal_export(
    export_id: str,
    actor: PersonalActor = Depends(get_current_personal_actor),
    session: AsyncSession = Depends(get_db_session),
) -> PersonalDataExportOut:
    return await service.get_personal_data_export(session, actor=actor, export_id=export_id)


@router.post(
    "/personal/privacy/delete-request",
    response_model=PersonalDeleteRequestOut,
    summary="Yêu cầu đóng và xóa không gian Personal theo chính sách lưu trữ",
)
async def request_personal_deletion(
    payload: PersonalDeleteRequestIn,
    actor: PersonalActor = Depends(get_current_personal_actor),
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> PersonalDeleteRequestOut:
    return await service.request_personal_deletion(
        session,
        actor=actor,
        confirm_phrase=payload.confirm_phrase,
        settings=settings,
    )
