"""Kiểm thử bảo mật: cô lập tuyệt đối giữa 2 PersonalWorkspace và chặn Personal gọi API Business/Customer."""

from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings
from app.core.email import get_default_in_memory_email_sender
from app.main import create_app


async def _register_verified_personal(client: AsyncClient, email: str, name: str) -> str:
    sender = get_default_in_memory_email_sender()
    sender.clear()
    await client.post(
        "/api/v1/auth/personal/register",
        json={"full_name": name, "email": email, "password": "MatKhauPersonal#2026"},
    )
    tok = sender.sent_messages[-1].token
    assert tok
    await client.post("/api/v1/auth/email-verification/verify", json={"token": tok})
    login = await client.post(
        "/api/v1/auth/personal/login",
        json={"email": email, "password": "MatKhauPersonal#2026"},
    )
    assert login.status_code == 200
    return str(login.json()["access_token"])


@pytest.mark.asyncio
async def test_personal_cross_user_isolation_and_business_boundary(
    seeded_env: dict[str, object],
) -> None:
    session_factory: async_sessionmaker[AsyncSession] = seeded_env["session_factory"]  # type: ignore[assignment]
    base_settings: Settings = seeded_env["settings"]  # type: ignore[assignment]
    password = str(seeded_env["password"])
    app = create_app(settings=base_settings, session_factory=session_factory)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:  # type: ignore[arg-type]
        tok_a = await _register_verified_personal(client, "user.a@personal.local", "Personal A")
        tok_b = await _register_verified_personal(client, "user.b@personal.local", "Personal B")

        # 1. User A tạo request, task, message, workflow, memory
        req_a = (
            await client.post(
                "/api/v1/personal/requests",
                headers={"Authorization": f"Bearer {tok_a}"},
                json={"title": "Bí mật A", "description": "Nội dung riêng tư của A."},
            )
        ).json()
        req_a_id = req_a["id"]

        task_a = (
            await client.post(
                f"/api/v1/personal/requests/{req_a_id}/tasks",
                headers={"Authorization": f"Bearer {tok_a}"},
                json={"title": "Task riêng của A"},
            )
        ).json()

        wf_a_res = await client.post(
            "/api/v1/personal/workflows",
            headers={"Authorization": f"Bearer {tok_a}"},
            json={
                "code": "wf-a-private",
                "name": "Quy trình riêng A",
                "graph": {
                    "workflow_id": "wf-a-private",
                    "version": 1,
                    "name": "Quy trình riêng A",
                    "domain_pack": "personal_core",
                    "request_type": "PERSONAL_TASK",
                    "nodes": [
                        {"id": "n1", "type": "TRIGGER", "name": "Start", "config": {"source": "manual"}},
                        {"id": "n2", "type": "END", "name": "End", "config": {"expected_outcome": "VERIFIED"}},
                    ],
                    "edges": [{"id": "e1", "source": "n1", "target": "n2"}],
                },
            },
        )
        assert wf_a_res.status_code == 201
        wf_a = wf_a_res.json()
        ver_a_id = wf_a["versions"][0]["id"]
        pub_res = await client.post(
            f"/api/v1/personal/workflows/{wf_a['id']}/versions/{ver_a_id}/publish",
            headers={"Authorization": f"Bearer {tok_a}"},
        )
        assert pub_res.status_code == 200
        run_a_res = await client.post(
            "/api/v1/personal/workflow-runs",
            headers={"Authorization": f"Bearer {tok_a}"},
            json={"request_id": req_a_id, "workflow_version_id": ver_a_id},
        )
        assert run_a_res.status_code == 201
        run_a = run_a_res.json()

        # 2. User B không thể đọc/sửa/xóa bất kỳ tài nguyên nào của User A (tất cả trả 404)
        assert (
            await client.get(f"/api/v1/personal/requests/{req_a_id}", headers={"Authorization": f"Bearer {tok_b}"})
        ).status_code == 404
        assert (
            await client.patch(
                f"/api/v1/personal/requests/{req_a_id}",
                headers={"Authorization": f"Bearer {tok_b}"},
                json={"title": "Đọc trộm"},
            )
        ).status_code == 404
        assert (
            await client.delete(f"/api/v1/personal/requests/{req_a_id}", headers={"Authorization": f"Bearer {tok_b}"})
        ).status_code == 404
        assert (
            await client.post(
                f"/api/v1/personal/requests/{req_a_id}/messages",
                headers={"Authorization": f"Bearer {tok_b}"},
                json={"body": "Gửi trộm"},
            )
        ).status_code == 404
        assert (
            await client.post(
                f"/api/v1/personal/tasks/{task_a['id']}/claim",
                headers={"Authorization": f"Bearer {tok_b}"},
            )
        ).status_code == 404
        assert (
            await client.get(
                f"/api/v1/personal/workflow-runs/{run_a['id']}",
                headers={"Authorization": f"Bearer {tok_b}"},
            )
        ).status_code == 404
        assert (
            await client.get(
                f"/api/v1/personal/workflow-runs/{run_a['id']}/events?once=true",
                headers={"Authorization": f"Bearer {tok_b}"},
            )
        ).status_code == 404

        # 3. Thử truyền user_id / workspace_id / organization_id / membership_id trong body bị từ chối 422
        forged_body = await client.post(
            "/api/v1/personal/requests",
            headers={"Authorization": f"Bearer {tok_b}"},
            json={
                "title": "Thử đổi scope",
                "description": "Gửi kèm workspace_id giả mạo.",
                "workspace_id": req_a["personal_workspace_id"],
            },
        )
        assert forged_body.status_code == 422

        # 4. Personal-only user bị từ chối ở toàn bộ API Business và không tự có quyền Customer Project
        assert (await client.get("/api/v1/departments", headers={"Authorization": f"Bearer {tok_a}"})).status_code == 401
        assert (await client.get("/api/v1/users", headers={"Authorization": f"Bearer {tok_a}"})).status_code == 401
        assert (await client.get("/api/v1/audit-logs", headers={"Authorization": f"Bearer {tok_a}"})).status_code == 401
        assert (await client.get("/api/v1/metrics/overview", headers={"Authorization": f"Bearer {tok_a}"})).status_code == 401
        assert (
            await client.get("/api/v1/business/projects", headers={"Authorization": f"Bearer {tok_a}"})
        ).status_code == 401

        # 5. Token Enterprise không dùng được ở tuyến Personal workspace
        mgr_tok = (
            await client.post("/api/v1/auth/login", json={"email": "manager@vadiras.local", "password": password})
        ).json()["access_token"]
        assert (await client.get("/api/v1/personal/me", headers={"Authorization": f"Bearer {mgr_tok}"})).status_code == 401
