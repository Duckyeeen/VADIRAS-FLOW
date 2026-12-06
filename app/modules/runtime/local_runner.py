"""Bộ thực thi quy trình cục bộ dự phòng khi Temporal Server không kết nối (môi trường demo/dev nhẹ)."""

from __future__ import annotations

from collections import deque
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.modules.ai_intelligence.providers.base import LLMProvider
from app.modules.connectors.providers.base import BaseConnector
from app.modules.observability.events import enqueue_outbox_event
from app.modules.workflows.dsl.conditions import evaluate_condition_expr
from app.modules.workflows.models import NodeRunStatus, WorkflowRunStatus

from .activities import RuntimeActivities
from .contracts import (
    NodeExecutionInput,
    NodeStatusUpdateInput,
    RunStatusUpdateInput,
    WorkflowRunInput,
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _resolve_node_inputs(
    input_mapping: dict[str, Any],
    eval_context: dict[str, Any],
) -> dict[str, Any]:
    resolved: dict[str, Any] = {}
    for target_key, source_expr in input_mapping.items():
        if not isinstance(source_expr, str) or "." not in source_expr:
            continue
        src_node, src_field = source_expr.split(".", 1)
        src_bucket = eval_context.get(src_node)
        if isinstance(src_bucket, dict) and src_field in src_bucket:
            resolved[target_key] = src_bucket[src_field]
    return resolved


def _topological_order(nodes: list[dict[str, Any]], edges: list[dict[str, Any]]) -> list[dict[str, Any]]:
    by_id = {str(n["id"]): n for n in nodes if n.get("id")}
    indegree: dict[str, int] = {nid: 0 for nid in by_id}
    adj: dict[str, list[str]] = {nid: [] for nid in by_id}
    for edge in edges:
        src = str(edge.get("source") or "")
        tgt = str(edge.get("target") or "")
        if src in by_id and tgt in by_id:
            adj[src].append(tgt)
            indegree[tgt] += 1

    queue = deque([nid for nid, deg in indegree.items() if deg == 0])
    ordered: list[dict[str, Any]] = []
    while queue:
        nid = queue.popleft()
        ordered.append(by_id[nid])
        for nxt in adj[nid]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                queue.append(nxt)

    if len(ordered) < len(by_id):
        seen = {str(n["id"]) for n in ordered}
        ordered.extend(n for nid, n in by_id.items() if nid not in seen)
    return ordered


async def _emit_outbox(
    session_factory: async_sessionmaker[AsyncSession],
    *,
    inp: WorkflowRunInput,
    event_type: str,
    payload: dict[str, Any],
) -> None:
    if inp.scope_type == "PERSONAL" or not inp.organization_id:
        return
    async with session_factory() as session:
        await enqueue_outbox_event(
            session,
            organization_id=inp.organization_id,
            event_type=event_type,
            aggregate_type="workflow_run",
            aggregate_id=inp.workflow_run_id,
            actor_type="SYSTEM",
            actor_id="local_fallback_runner",
            request_id=inp.request_id,
            workflow_run_id=inp.workflow_run_id,
            payload=payload,
        )
        await session.commit()


async def execute_workflow_run_locally(
    *,
    session_factory: async_sessionmaker[AsyncSession],
    inp: WorkflowRunInput,
    connector: BaseConnector | None = None,
    llm_provider: LLMProvider | None = None,
) -> dict[str, Any]:
    """Chạy trực tiếp các bước quy trình theo thứ tự topo khi Temporal Server chưa khởi chạy.

    - Dùng lại nguyên vẹn `RuntimeActivities` nên toàn bộ `WorkflowNodeRun`, `HumanTask`,
      `ApprovalRequest`, `ExecutionEvidence`, `VerificationRun` và outbox SSE đều được ghi thật.
    - Dừng ở trạng thái `WAITING_APPROVAL` hoặc `WAITING_EVENT` ngay khi gặp cổng duyệt/việc con người.
    - Tự khép về `COMPLETED` nếu toàn bộ chuỗi bước tự động hoàn tất đến `END`.
    """
    activities = RuntimeActivities(
        session_factory=session_factory,
        connector=connector,
        llm_provider=llm_provider,
    )
    graph = dict(inp.graph_json or {})
    nodes = list(graph.get("nodes") or [])
    edges = list(graph.get("edges") or [])
    ordered_nodes = _topological_order(nodes, edges)

    started_iso = _now_iso()
    await activities.update_run_status_activity(
        RunStatusUpdateInput(
            organization_id=inp.organization_id,
            workflow_run_id=inp.workflow_run_id,
            status=WorkflowRunStatus.RUNNING.value,
            started_at_iso=started_iso,
            scope_type=inp.scope_type,
            personal_workspace_id=inp.personal_workspace_id,
        )
    )

    eval_context: dict[str, Any] = {"trigger": dict(inp.trigger_input or {})}
    completed_nodes: list[str] = []
    failed_nodes: list[str] = []
    last_verification_outcome: str | None = None
    terminal_status = WorkflowRunStatus.COMPLETED.value

    edges_by_target: dict[str, list[dict[str, Any]]] = {}
    for edge in edges:
        tgt = str(edge.get("target") or "")
        edges_by_target.setdefault(tgt, []).append(edge)

    for node in ordered_nodes:
        node_id = str(node.get("id") or "")
        node_type = str(node.get("type") or "").strip().upper()
        node_name = str(node.get("name") or node_id)
        node_config = dict(node.get("config") or {})
        risk_class = str(node.get("risk_class") or "LOW").upper()

        # Kiểm tra điều kiện cạnh vào (nếu có)
        incoming = edges_by_target.get(node_id, [])
        if incoming:
            has_active_edge = False
            for edge in incoming:
                cond = edge.get("condition_expr")
                if not cond:
                    has_active_edge = True
                    break
                try:
                    if evaluate_condition_expr(str(cond), eval_context):
                        has_active_edge = True
                        break
                except Exception:
                    continue
            if not has_active_edge:
                await activities.persist_node_state_activity(
                    NodeStatusUpdateInput(
                        organization_id=inp.organization_id,
                        workflow_run_id=inp.workflow_run_id,
                        node_id=node_id,
                        node_type=node_type,
                        status=NodeRunStatus.SKIPPED.value,
                        attempt=1,
                        started_at_iso=_now_iso(),
                        finished_at_iso=_now_iso(),
                        scope_type=inp.scope_type,
                        personal_workspace_id=inp.personal_workspace_id,
                    )
                )
                continue

        resolved_inputs = dict(inp.trigger_input or {})
        resolved_inputs.update(_resolve_node_inputs(dict(node.get("input_mapping") or {}), eval_context))
        if node_type == "VERIFICATION":
            # Truyền thêm output bước trước để bước xác minh đối chiếu
            for prev_out in eval_context.values():
                if isinstance(prev_out, dict) and prev_out.get("external_id"):
                    resolved_inputs.setdefault("external_id", prev_out["external_id"])
                    resolved_inputs.setdefault("repository", prev_out.get("repository"))

        node_started_iso = _now_iso()
        await activities.persist_node_state_activity(
            NodeStatusUpdateInput(
                organization_id=inp.organization_id,
                workflow_run_id=inp.workflow_run_id,
                node_id=node_id,
                node_type=node_type,
                status=NodeRunStatus.RUNNING.value,
                attempt=1,
                input_summary=resolved_inputs,
                started_at_iso=node_started_iso,
                scope_type=inp.scope_type,
                personal_workspace_id=inp.personal_workspace_id,
            )
        )

        try:
            node_out = await activities.execute_node_activity(
                NodeExecutionInput(
                    organization_id=inp.organization_id,
                    workflow_run_id=inp.workflow_run_id,
                    request_id=inp.request_id,
                    workflow_version_id=inp.workflow_version_id,
                    node_id=node_id,
                    node_type=node_type,
                    node_name=node_name,
                    node_config=node_config,
                    resource_scope=node.get("resource_scope"),
                    risk_class=risk_class,
                    estimated_cost_usd=float(node.get("estimated_cost_usd") or 0.01),
                    resolved_inputs=resolved_inputs,
                    idempotency_key=f"local:{inp.workflow_run_id}:{node_id}:1",
                    attempt=1,
                    started_by_user_id=inp.started_by_user_id,
                    started_by_membership_id=inp.started_by_membership_id,
                    scope_type=inp.scope_type,
                    personal_workspace_id=inp.personal_workspace_id,
                )
            )
        except Exception as exc:
            failed_nodes.append(node_id)
            await activities.persist_node_state_activity(
                NodeStatusUpdateInput(
                    organization_id=inp.organization_id,
                    workflow_run_id=inp.workflow_run_id,
                    node_id=node_id,
                    node_type=node_type,
                    status=NodeRunStatus.FAILED.value,
                    attempt=1,
                    error_class="LOCAL_EXECUTION_ERROR",
                    error_message=str(exc),
                    finished_at_iso=_now_iso(),
                    scope_type=inp.scope_type,
                    personal_workspace_id=inp.personal_workspace_id,
                )
            )
            terminal_status = WorkflowRunStatus.FAILED.value
            break

        eval_context[node_id] = dict(node_out.output or {})
        ver_out = (node_out.output or {}).get("verification_outcome") or (node_out.output or {}).get("outcome")
        if ver_out:
            last_verification_outcome = str(ver_out)

        if node_out.requires_wait:
            wait_node_status = (
                NodeRunStatus.WAITING_APPROVAL.value
                if node_out.wait_kind == "APPROVAL"
                else NodeRunStatus.WAITING_EVENT.value
            )
            wait_run_status = (
                WorkflowRunStatus.WAITING_APPROVAL.value
                if node_out.wait_kind == "APPROVAL"
                else WorkflowRunStatus.WAITING_EVENT.value
            )
            await activities.persist_node_state_activity(
                NodeStatusUpdateInput(
                    organization_id=inp.organization_id,
                    workflow_run_id=inp.workflow_run_id,
                    node_id=node_id,
                    node_type=node_type,
                    status=wait_node_status,
                    attempt=1,
                    output_summary=node_out.output,
                    scope_type=inp.scope_type,
                    personal_workspace_id=inp.personal_workspace_id,
                )
            )
            await activities.update_run_status_activity(
                RunStatusUpdateInput(
                    organization_id=inp.organization_id,
                    workflow_run_id=inp.workflow_run_id,
                    status=wait_run_status,
                    result_summary={
                        "mode": "local_fallback",
                        "waiting_node_id": node_id,
                        "wait_kind": node_out.wait_kind,
                        "approval_id": node_out.approval_id,
                        "human_task_id": node_out.human_task_id,
                        "completed_nodes": completed_nodes,
                    },
                    scope_type=inp.scope_type,
                    personal_workspace_id=inp.personal_workspace_id,
                )
            )
            await _emit_outbox(
                session_factory,
                inp=inp,
                event_type="WORKFLOW_WAITING_APPROVAL" if node_out.wait_kind == "APPROVAL" else "WORKFLOW_WAITING_EVENT",
                payload={"node_id": node_id, "wait_kind": node_out.wait_kind, "status": wait_run_status},
            )
            return {
                "terminal_status": wait_run_status,
                "completed_nodes": completed_nodes,
                "waiting_node_id": node_id,
            }

        completed_nodes.append(node_id)
        await activities.persist_node_state_activity(
            NodeStatusUpdateInput(
                organization_id=inp.organization_id,
                workflow_run_id=inp.workflow_run_id,
                node_id=node_id,
                node_type=node_type,
                status=NodeRunStatus.COMPLETED.value,
                attempt=1,
                output_summary=node_out.output,
                finished_at_iso=_now_iso(),
                scope_type=inp.scope_type,
                personal_workspace_id=inp.personal_workspace_id,
            )
        )
        await _emit_outbox(
            session_factory,
            inp=inp,
            event_type="NODE_COMPLETED",
            payload={"node_id": node_id, "node_type": node_type, "status": NodeRunStatus.COMPLETED.value},
        )

    summary = {
        "mode": "local_fallback",
        "completed_nodes": completed_nodes,
        "failed_nodes": failed_nodes,
        "verification_outcome": last_verification_outcome,
    }
    await activities.update_run_status_activity(
        RunStatusUpdateInput(
            organization_id=inp.organization_id,
            workflow_run_id=inp.workflow_run_id,
            status=terminal_status,
            finished_at_iso=_now_iso(),
            result_summary=summary,
            scope_type=inp.scope_type,
            personal_workspace_id=inp.personal_workspace_id,
        )
    )
    await _emit_outbox(
        session_factory,
        inp=inp,
        event_type="WORKFLOW_COMPLETED" if terminal_status == WorkflowRunStatus.COMPLETED.value else "WORKFLOW_FAILED",
        payload={"status": terminal_status, "completed_nodes": len(completed_nodes)},
    )
    return {
        "terminal_status": terminal_status,
        "completed_nodes": completed_nodes,
        "failed_nodes": failed_nodes,
    }
