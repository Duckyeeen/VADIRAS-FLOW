"""Kiểm thử Workflows, Temporal Runtime, SSE, AI Analysis, Approvals và Memory trong không gian Personal."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings
from app.core.email import get_default_in_memory_email_sender
from app.main import create_app
from app.modules.governance.models import ApprovalRequest, ApprovalRequestStatus
from app.modules.governance.policy_engine import compute_parameter_hash


@pytest.mark.asyncio
async def test_personal_workflows_runtime_sse_ai_approvals_and_memory(
    seeded_env: dict[str, object],
) -> None:
    session_factory: async_sessionmaker[AsyncSession] = seeded_env["session_factory"]  # type: ignore[assignment]
    base_settings: Settings = seeded_env["settings"]  # type: ignore[assignment]
    app = create_app(settings=base_settings, session_factory=session_factory)
    sender = get_default_in_memory_email_sender()
    sender.clear()

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:  # type: ignore[arg-type]
        await client.post(
            "/api/v1/auth/personal/register",
            json={"full_name": "Kỹ sư Personal", "email": "dev.personal@example.com", "password": "MatKhauPersonal#2026"},
        )
        ver_tok = sender.sent_messages[-1].token
        assert ver_tok
        await client.post("/api/v1/auth/email-verification/verify", json={"token": ver_tok})
        login = await client.post(
            "/api/v1/auth/personal/login",
            json={"email": "dev.personal@example.com", "password": "MatKhauPersonal#2026"},
        )
        tok = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {tok}"}

        # 1. Node registry cho Personal không chứa CONNECTOR_ACTION tổ chức
        nodes_res = await client.get("/api/v1/personal/workflows/node-types", headers=headers)
        assert nodes_res.status_code == 200
        node_types = {item["type"] for item in nodes_res.json()["node_types"]}
        assert "CONNECTOR_ACTION" not in node_types
        assert "AI_ANALYSIS" in node_types

        # Thử validate graph chứa CONNECTOR_ACTION -> bị chặn 403 PERSONAL_NODE_FORBIDDEN
        bad_graph = await client.post(
            "/api/v1/personal/workflows/validate",
            headers=headers,
            json={
                "graph": {
                    "workflow_id": "bad-personal-wf",
                    "version": 1,
                    "name": "Bad Personal Flow",
                    "domain_pack": "personal_core",
                    "request_type": "PERSONAL_TASK",
                    "nodes": [
                        {"id": "n1", "type": "TRIGGER", "name": "Start", "config": {"source": "manual"}},
                        {"id": "n2", "type": "CONNECTOR_ACTION", "name": "GitHub", "config": {"connector": "github", "action": "create_issue"}},
                        {"id": "n3", "type": "END", "name": "End", "config": {"expected_outcome": "VERIFIED"}},
                    ],
                    "edges": [
                        {"id": "e1", "source": "n1", "target": "n2"},
                        {"id": "e2", "source": "n2", "target": "n3"},
                    ],
                }
            },
        )
        assert bad_graph.status_code == 403
        assert bad_graph.json()["error"]["code"] == "PERSONAL_NODE_FORBIDDEN"

        # 2. Tạo request, phân tích AI, đề xuất workflow, lưu + publish + chạy + SSE + pause/resume/cancel
        req = (
            await client.post(
                "/api/v1/personal/requests",
                headers=headers,
                json={"title": "Tự động hóa ghi chú họp", "description": "Gửi tóm tắt cho me@personal.com."},
            )
        ).json()
        req_id = req["id"]

        ai_res = await client.post(f"/api/v1/personal/requests/{req_id}/analyze", headers=headers)
        assert ai_res.status_code == 200
        assert ai_res.json()["personal_workspace_id"] == req["personal_workspace_id"]

        prop_res = await client.post(
            "/api/v1/personal/workflows/propose",
            headers=headers,
            json={"request_id": req_id, "goal": "Tổng hợp ghi chú"},
        )
        assert prop_res.status_code == 200
        assert prop_res.json()["validation_report"]["valid"] is True

        wf_res = await client.post(
            "/api/v1/personal/workflows",
            headers=headers,
            json={
                "code": "personal-meeting-flow",
                "name": "Luồng ghi chú cá nhân",
                "graph": prop_res.json()["proposed_graph"],
            },
        )
        assert wf_res.status_code == 201
        wf_id = wf_res.json()["id"]
        ver_id = wf_res.json()["versions"][0]["id"]

        pub_res = await client.post(
            f"/api/v1/personal/workflows/{wf_id}/versions/{ver_id}/publish",
            headers=headers,
        )
        assert pub_res.status_code == 200
        assert pub_res.json()["status"] == "PUBLISHED"

        run_res = await client.post(
            "/api/v1/personal/workflow-runs",
            headers={**headers, "Idempotency-Key": "per-run-1"},
            json={"request_id": req_id, "workflow_version_id": ver_id},
        )
        assert run_res.status_code == 201
        run_id = run_res.json()["id"]

        # Replay idempotency
        run_replay = await client.post(
            "/api/v1/personal/workflow-runs",
            headers={**headers, "Idempotency-Key": "per-run-1"},
            json={"request_id": req_id, "workflow_version_id": ver_id},
        )
        assert run_replay.status_code == 200 and run_replay.json()["idempotent_replay"] is True

        # SSE once=true trả về snapshot và sự kiện WORKFLOW_STARTED của Personal
        sse_res = await client.get(f"/api/v1/personal/workflow-runs/{run_id}/events?once=true", headers=headers)
        assert sse_res.status_code == 200
        assert "event: snapshot" in sse_res.text
        assert "WORKFLOW_STARTED" in sse_res.text

        pause_res = await client.post(
            f"/api/v1/personal/workflow-runs/{run_id}/pause",
            headers=headers,
            json={"reason": "Tạm dừng kiểm tra"},
        )
        assert pause_res.status_code == 200 and pause_res.json()["status"] == "PAUSED"

        resume_res = await client.post(
            f"/api/v1/personal/workflow-runs/{run_id}/resume",
            headers=headers,
            json={"reason": "Tiếp tục"},
        )
        assert resume_res.status_code == 200 and resume_res.json()["status"] == "RUNNING"

        cancel_res = await client.post(
            f"/api/v1/personal/workflow-runs/{run_id}/cancel",
            headers=headers,
            json={"reason": "Không cần chạy nữa"},
        )
        assert cancel_res.status_code == 200 and cancel_res.json()["status"] == "CANCELLED"

        # 3. Approval & Memory riêng tư trong Personal
        async with session_factory() as session:
            params = {"step": "notify"}
            app_req = ApprovalRequest(
                organization_id=None,
                personal_workspace_id=req["personal_workspace_id"],
                request_id=req_id,
                workflow_run_id=run_id,
                workflow_version_id=ver_id,
                node_id="n3",
                action="personal:confirm",
                parameters_json=params,
                parameter_hash=compute_parameter_hash(
                    action="personal:confirm",
                    parameters=params,
                    resource_scope=f"personal:{req['personal_workspace_id']}",
                ),
                resource_scope=f"personal:{req['personal_workspace_id']}",
                policy_version="v1",
                risk_level="MEDIUM",
                required_role="personal_owner",
                status=ApprovalRequestStatus.PENDING.value,
                requested_by_actor_id="system",
                expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
            )
            session.add(app_req)
            await session.commit()
            app_id = app_req.id

        dec_res = await client.post(
            f"/api/v1/personal/approvals/{app_id}/decide",
            headers=headers,
            json={"decision": "APPROVED", "rationale": "Chủ workspace xác nhận"},
        )
        assert dec_res.status_code == 200 and dec_res.json()["status"] == "APPROVED"

        mem_create = await client.post(
            "/api/v1/personal/memory",
            headers=headers,
            json={"title": "Mẫu ghi chú họp tuần", "content": "Luôn tóm tắt quyết định và người phụ trách."},
        )
        assert mem_create.status_code == 201
        mem_search = await client.get("/api/v1/personal/memory/search?q=tóm+tắt+quyết+định", headers=headers)
        assert mem_search.status_code == 200
        assert len(mem_search.json()["items"]) == 1
