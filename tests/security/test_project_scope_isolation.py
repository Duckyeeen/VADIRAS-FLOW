"""Kiểm thử bảo mật: tách phạm vi Project, chống truy cập chéo cùng khách hàng và ngữ cảnh kép."""

from __future__ import annotations

import pytest
import sqlalchemy as sa
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings
from app.core.email import get_default_in_memory_email_sender
from app.main import create_app
from app.modules.identity.models import Membership


@pytest.mark.asyncio
async def test_project_scope_isolation_and_dual_context_boundary(
    seeded_env: dict[str, object],
) -> None:
    session_factory: async_sessionmaker[AsyncSession] = seeded_env["session_factory"]  # type: ignore[assignment]
    password = str(seeded_env["password"])
    base_settings: Settings = seeded_env["settings"]  # type: ignore[assignment]
    # Kiểm thử ở chế độ nghiêm ngặt tắt fallback đường Customer cũ
    strict_settings = Settings(
        app_env=base_settings.app_env,
        database_url=base_settings.database_url,
        temporal_address="",
        jwt_secret_key=base_settings.jwt_secret_key,
        customer_project_scope_enforced=True,
        legacy_customer_ref_fallback_enabled=False,
    )
    app = create_app(settings=strict_settings, session_factory=session_factory)
    sender = get_default_in_memory_email_sender()

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:  # type: ignore[arg-type]
        mgr_a_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "manager@vadiras.local", "password": password},
        )
        mgr_a_token = mgr_a_login.json()["access_token"]

        admin_b_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "admin@other.local", "password": password},
        )
        admin_b_token = admin_b_login.json()["access_token"]

        # 1. Tạo 2 project thuộc CÙNG một khách hàng (`CUST-SAME`) trong Tổ chức A
        p1 = (
            await client.post(
                "/api/v1/business/projects",
                headers={"Authorization": f"Bearer {mgr_a_token}"},
                json={"code": "PRJ-SAME-1", "name": "Dự án 1 của ACME", "customer_account_ref": "CUST-SAME"},
            )
        ).json()
        p2 = (
            await client.post(
                "/api/v1/business/projects",
                headers={"Authorization": f"Bearer {mgr_a_token}"},
                json={"code": "PRJ-SAME-2", "name": "Dự án 2 của ACME", "customer_account_ref": "CUST-SAME"},
            )
        ).json()

        # 2. Tạo 2 tài khoản Customer thuần túy (KHÔNG có Membership): cust1 ở P1, cust2 ở P2
        async def _setup_customer(email: str, name: str) -> tuple[str, str]:
            sender.clear()
            await client.post(
                "/api/v1/auth/account/register",
                json={"full_name": name, "email": email, "password": "MatKhauCustomer#2026"},
            )
            tok = sender.sent_messages[-1].token
            assert tok
            await client.post("/api/v1/auth/email-verification/verify", json={"token": tok})
            login = await client.post(
                "/api/v1/auth/account/login",
                json={"email": email, "password": "MatKhauCustomer#2026"},
            )
            me_ctx = await client.get(
                "/api/v1/auth/contexts",
                headers={"Authorization": f"Bearer {login.json()['access_token']}"},
            )
            return login.json()["access_token"], me_ctx.json()["user_id"]

        cust1_token, cust1_uid = await _setup_customer("cust1@sameclient.local", "Customer 1")
        cust2_token, _ = await _setup_customer("cust2@sameclient.local", "Customer 2")

        inv1 = (
            await client.post(
                f"/api/v1/business/projects/{p1['id']}/invitations",
                headers={"Authorization": f"Bearer {mgr_a_token}"},
                json={"invited_email": "cust1@sameclient.local"},
            )
        ).json()
        inv2 = (
            await client.post(
                f"/api/v1/business/projects/{p2['id']}/invitations",
                headers={"Authorization": f"Bearer {mgr_a_token}"},
                json={"invited_email": "cust2@sameclient.local"},
            )
        ).json()
        await client.post(f"/api/v1/customer/invitations/{inv1['id']}/accept", headers={"Authorization": f"Bearer {cust1_token}"})
        await client.post(f"/api/v1/customer/invitations/{inv2['id']}/accept", headers={"Authorization": f"Bearer {cust2_token}"})

        # Xác nhận chấp nhận lời mời KHÔNG tạo Membership cho Customer
        async with session_factory() as session:
            mems = (
                await session.execute(sa.select(Membership).where(Membership.user_id == cust1_uid))
            ).scalars().all()
            assert mems == []

        # 3. Cust1 tạo request trong P1; Cust2 tạo request trong P2
        req_p1 = await client.post(
            f"/api/v1/customer/projects/{p1['id']}/requests",
            headers={"Authorization": f"Bearer {cust1_token}"},
            json={"title": "Yêu cầu trong P1", "description": "Mô tả đủ dài cho P1.", "request_type": "SERVICE_REQUEST"},
        )
        assert req_p1.status_code == 201
        req_p1_id = req_p1.json()["id"]

        req_p2 = await client.post(
            f"/api/v1/customer/projects/{p2['id']}/requests",
            headers={"Authorization": f"Bearer {cust2_token}"},
            json={"title": "Yêu cầu trong P2", "description": "Mô tả đủ dài cho P2.", "request_type": "SERVICE_REQUEST"},
        )
        assert req_p2.status_code == 201
        req_p2_id = req_p2.json()["id"]

        # 4. Cust1 không được phép gửi org_id/customer_account_ref giả (ContractModel trả 422)
        forged = await client.post(
            f"/api/v1/customer/projects/{p1['id']}/requests",
            headers={"Authorization": f"Bearer {cust1_token}"},
            json={
                "title": "Giả mạo scope",
                "description": "Thử truyền customer_account_ref từ client.",
                "customer_account_ref": "OTHER-ORG",
            },
        )
        assert forged.status_code == 422

        # 5. Cust1 truy cập chéo P2 (list, detail, message, clarification, verification) đều bị trả 404
        assert (
            await client.get(f"/api/v1/customer/projects/{p2['id']}/requests", headers={"Authorization": f"Bearer {cust1_token}"})
        ).status_code == 404
        assert (
            await client.get(
                f"/api/v1/customer/projects/{p1['id']}/requests/{req_p2_id}",
                headers={"Authorization": f"Bearer {cust1_token}"},
            )
        ).status_code == 404
        assert (
            await client.post(
                f"/api/v1/customer/projects/{p1['id']}/requests/{req_p2_id}/messages",
                headers={"Authorization": f"Bearer {cust1_token}"},
                json={"body": "Chéo project"},
            )
        ).status_code == 404
        assert (
            await client.post(
                f"/api/v1/customer/projects/{p1['id']}/requests/{req_p2_id}/clarifications",
                headers={"Authorization": f"Bearer {cust1_token}"},
                json={"answer": "Chéo project"},
            )
        ).status_code == 404
        assert (
            await client.get(
                f"/api/v1/customer/projects/{p1['id']}/requests/{req_p2_id}/verification",
                headers={"Authorization": f"Bearer {cust1_token}"},
            )
        ).status_code == 404

        # 6. User chỉ có ProjectMember gọi API nội bộ đều bị từ chối
        assert (await client.get("/api/v1/requests", headers={"Authorization": f"Bearer {cust1_token}"})).status_code == 401
        assert (await client.get("/api/v1/tasks", headers={"Authorization": f"Bearer {cust1_token}"})).status_code == 401
        assert (await client.get("/api/v1/audit-logs", headers={"Authorization": f"Bearer {cust1_token}"})).status_code == 401

        # Legacy CUSTOMER_CONTACT cũng bị chặn trên đường /api/v1/requests khi đã tắt fallback
        legacy_cust_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "customer@client.local", "password": password},
        )
        legacy_tok = legacy_cust_login.json()["access_token"]
        legacy_deny = await client.get("/api/v1/requests", headers={"Authorization": f"Bearer {legacy_tok}"})
        assert legacy_deny.status_code == 403
        assert legacy_deny.json()["error"]["code"] == "LEGACY_CUSTOMER_ENDPOINT_DISABLED"

        # 7. Ngữ cảnh kép (Dual-Context): Admin Tổ chức B được mời vào P1 của Tổ chức A
        #    -> vẫn gọi được API nội bộ Tổ chức B bình thường, vừa dùng Customer Workspace của P1 ở Tổ chức A,
        #    -> tuyệt đối không gọi được API nội bộ Tổ chức A!
        async with session_factory() as session:
            from app.modules.identity.models import User

            await session.execute(
                sa.update(User)
                .where(User.email == "admin@other.local")
                .values(email_verified_at=sa.func.now())
            )
            await session.commit()

        inv_dual = (
            await client.post(
                f"/api/v1/business/projects/{p1['id']}/invitations",
                headers={"Authorization": f"Bearer {mgr_a_token}"},
                json={"invited_email": "admin@other.local"},
            )
        ).json()
        acc_dual = await client.post(
            f"/api/v1/customer/invitations/{inv_dual['id']}/accept",
            headers={"Authorization": f"Bearer {admin_b_token}"},
        )
        assert acc_dual.status_code == 200

        # Dùng token Enterprise của Org B vẫn xem được P1 ở Org A qua Customer Workspace
        dual_p1_list = await client.get(
            f"/api/v1/customer/projects/{p1['id']}/requests",
            headers={"Authorization": f"Bearer {admin_b_token}"},
        )
        assert dual_p1_list.status_code == 200
        assert dual_p1_list.json()["items"][0]["id"] == req_p1_id

        # Nhưng dùng token Org B gọi detail nội bộ của req_p1_id ở Org A -> bị chặn 404
        assert (
            await client.get(
                f"/api/v1/requests/{req_p1_id}",
                headers={"Authorization": f"Bearer {admin_b_token}"},
            )
        ).status_code == 404
