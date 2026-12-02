"""Kiểm thử API Business Projects/Invitations/Members và quy tắc transaction/race/idempotency."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone

import pytest
import sqlalchemy as sa
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings
from app.core.email import get_default_in_memory_email_sender
from app.main import create_app
from app.modules.projects.models import ProjectInvitation


async def _login_enterprise(client: AsyncClient, email: str, password: str) -> str:
    res = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return str(res.json()["access_token"])


async def _register_verify_and_login_account(
    client: AsyncClient,
    *,
    email: str,
    full_name: str,
    password: str,
) -> str:
    sender = get_default_in_memory_email_sender()
    sender.clear()
    reg = await client.post(
        "/api/v1/auth/account/register",
        json={"full_name": full_name, "email": email, "password": password},
    )
    assert reg.status_code == 202
    token = sender.sent_messages[-1].token
    assert token
    ver = await client.post("/api/v1/auth/email-verification/verify", json={"token": token})
    assert ver.status_code == 200
    login = await client.post("/api/v1/auth/account/login", json={"email": email, "password": password})
    assert login.status_code == 200
    return str(login.json()["access_token"])


@pytest.mark.asyncio
async def test_business_projects_invitations_lifecycle_idempotency_and_races(
    seeded_env: dict[str, object],
) -> None:
    session_factory: async_sessionmaker[AsyncSession] = seeded_env["session_factory"]  # type: ignore[assignment]
    password = str(seeded_env["password"])
    settings: Settings = seeded_env["settings"]  # type: ignore[assignment]
    app = create_app(settings=settings, session_factory=session_factory)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:  # type: ignore[arg-type]
        mgr_token = await _login_enterprise(client, "manager@vadiras.local", password)
        emp_token = await _login_enterprise(client, "employee@vadiras.local", password)

        # Nhân viên không có quyền `projects:manage` bị chặn 403
        deny_create = await client.post(
            "/api/v1/business/projects",
            headers={"Authorization": f"Bearer {emp_token}"},
            json={"code": "PRJ-NO-PERM", "name": "Không có quyền", "customer_account_ref": "CUST-X"},
        )
        assert deny_create.status_code == 403

        # 1. Manager tạo project cho ACME (khi chưa có member, có thể chỉnh ref; sau khi có member thì khóa)
        prj_res = await client.post(
            "/api/v1/business/projects",
            headers={"Authorization": f"Bearer {mgr_token}"},
            json={
                "code": "PRJ-ACME-NEW",
                "name": "Triển khai ERP Acme",
                "customer_account_ref": "CUST-ACME-NEW",
            },
        )
        assert prj_res.status_code == 201
        prj_id = prj_res.json()["id"]

        # 2. Đăng ký khách hàng bằng Gmail có dấu chấm để kiểm tra KHÔNG chuẩn hóa alias Gmail
        alias_token = await _register_verify_and_login_account(
            client,
            email="john.doe@gmail.com",
            full_name="John Dotted",
            password="MatKhauKhachHang#2026",
        )
        exact_token = await _register_verify_and_login_account(
            client,
            email="johndoe@gmail.com",
            full_name="John Exact",
            password="MatKhauKhachHang#2026",
        )

        # Mời `  JohnDoe@GMAIL.com  ` -> chỉ khớp `johndoe@gmail.com`, KHÔNG khớp `john.doe@gmail.com`
        inv_res = await client.post(
            f"/api/v1/business/projects/{prj_id}/invitations",
            headers={"Authorization": f"Bearer {mgr_token}"},
            json={"invited_email": "  JohnDoe@GMAIL.com  ", "role": "CUSTOMER_ADMIN", "expires_in_hours": 48},
        )
        assert inv_res.status_code == 201
        inv_id = inv_res.json()["id"]
        assert inv_res.json()["invited_email"] == "johndoe@gmail.com"

        # 2 request mời đồng thời cho cùng email phải an toàn, không tạo 2 bản ghi pending
        c1, c2 = await asyncio.gather(
            client.post(
                f"/api/v1/business/projects/{prj_id}/invitations",
                headers={"Authorization": f"Bearer {mgr_token}"},
                json={"invited_email": "johndoe@gmail.com", "role": "CUSTOMER_MEMBER", "expires_in_hours": 72},
            ),
            client.post(
                f"/api/v1/business/projects/{prj_id}/invitations",
                headers={"Authorization": f"Bearer {mgr_token}"},
                json={"invited_email": "johndoe@gmail.com", "role": "CUSTOMER_ADMIN", "expires_in_hours": 96},
            ),
        )
        assert c1.status_code == 201 and c2.status_code == 201
        assert c1.json()["id"] == inv_id and c2.json()["id"] == inv_id

        # Alias `john.doe@gmail.com` không thấy lời mời và cố accept bị 404
        alias_list = await client.get("/api/v1/customer/invitations", headers={"Authorization": f"Bearer {alias_token}"})
        assert alias_list.status_code == 200
        assert alias_list.json()["items"] == []
        alias_accept = await client.post(
            f"/api/v1/customer/invitations/{inv_id}/accept",
            headers={"Authorization": f"Bearer {alias_token}"},
        )
        assert alias_accept.status_code == 404

        # `johndoe@gmail.com` thấy lời mời, đánh dấu seen và accept (idempotent khi accept lặp)
        exact_list = await client.get("/api/v1/customer/invitations", headers={"Authorization": f"Bearer {exact_token}"})
        assert len(exact_list.json()["items"]) == 1

        seen_res = await client.post(
            f"/api/v1/customer/invitations/{inv_id}/seen",
            headers={"Authorization": f"Bearer {exact_token}"},
        )
        assert seen_res.status_code == 200 and seen_res.json()["seen_at"] is not None

        acc1 = await client.post(
            f"/api/v1/customer/invitations/{inv_id}/accept",
            headers={"Authorization": f"Bearer {exact_token}"},
        )
        acc2 = await client.post(
            f"/api/v1/customer/invitations/{inv_id}/accept",
            headers={"Authorization": f"Bearer {exact_token}"},
        )
        assert acc1.status_code == 200 and acc2.status_code == 200
        assert acc1.json()["project_member_id"] == acc2.json()["project_member_id"]
        member_id = acc1.json()["project_member_id"]

        # Sau khi đã có ProjectMember, đổi `customer_account_ref` bị chặn 409 CUSTOMER_REF_IMMUTABLE
        lock_ref = await client.patch(
            f"/api/v1/business/projects/{prj_id}",
            headers={"Authorization": f"Bearer {mgr_token}"},
            json={"customer_account_ref": "OTHER-REF"},
        )
        assert lock_ref.status_code == 409
        assert lock_ref.json()["error"]["code"] == "CUSTOMER_REF_IMMUTABLE"

        # 3. Gỡ thành viên -> chặn truy cập workspace ngay lập tức (404), nhưng mời lại phải tái kích hoạt bản ghi cũ
        del_mem = await client.delete(
            f"/api/v1/business/projects/{prj_id}/members/{member_id}",
            headers={"Authorization": f"Bearer {mgr_token}"},
        )
        assert del_mem.status_code == 200 and del_mem.json()["status"] == "REMOVED"

        blocked_ws = await client.get(
            f"/api/v1/customer/projects/{prj_id}/requests",
            headers={"Authorization": f"Bearer {exact_token}"},
        )
        assert blocked_ws.status_code == 404

        reinvite = await client.post(
            f"/api/v1/business/projects/{prj_id}/invitations",
            headers={"Authorization": f"Bearer {mgr_token}"},
            json={"invited_email": "johndoe@gmail.com", "role": "CUSTOMER_VIEWER", "expires_in_hours": 24},
        )
        assert reinvite.status_code == 201
        reaccept = await client.post(
            f"/api/v1/customer/invitations/{reinvite.json()['id']}/accept",
            headers={"Authorization": f"Bearer {exact_token}"},
        )
        assert reaccept.status_code == 200
        assert reaccept.json()["project_member_id"] == member_id  # tái kích hoạt bản ghi cũ, không tạo trùng

        # 4. Kiểm tra mời lại sau khi hết hạn, từ chối lời mời hết hạn (idempotent) và thu hồi vs chấp nhận
        inv_exp = await client.post(
            f"/api/v1/business/projects/{prj_id}/invitations",
            headers={"Authorization": f"Bearer {mgr_token}"},
            json={"invited_email": "john.doe@gmail.com", "role": "CUSTOMER_MEMBER", "expires_in_hours": 24},
        )
        inv_exp_id = inv_exp.json()["id"]
        async with session_factory() as session:
            await session.execute(
                sa.update(ProjectInvitation)
                .where(ProjectInvitation.id == inv_exp_id)
                .values(expires_at=datetime.now(timezone.utc) - timedelta(hours=1))
            )
            await session.commit()

        # Từ chối lời mời đã hết hạn -> idempotent 200 không báo lỗi nghiệp vụ gây nhiễu
        dec_exp = await client.post(
            f"/api/v1/customer/invitations/{inv_exp_id}/decline",
            headers={"Authorization": f"Bearer {alias_token}"},
        )
        assert dec_exp.status_code == 200
        dec_exp2 = await client.post(
            f"/api/v1/customer/invitations/{inv_exp_id}/decline",
            headers={"Authorization": f"Bearer {alias_token}"},
        )
        assert dec_exp2.status_code == 200

        # Mời lại sau khi hết hạn/từ chối -> tạo lời mời mới thành công, rồi thu hồi -> accept báo INVITATION_REVOKED
        reinv2 = await client.post(
            f"/api/v1/business/projects/{prj_id}/invitations",
            headers={"Authorization": f"Bearer {mgr_token}"},
            json={"invited_email": "john.doe@gmail.com", "role": "CUSTOMER_MEMBER", "expires_in_hours": 24},
        )
        assert reinv2.status_code == 201
        reinv2_id = reinv2.json()["id"]

        rev = await client.post(
            f"/api/v1/business/projects/{prj_id}/invitations/{reinv2_id}/revoke",
            headers={"Authorization": f"Bearer {mgr_token}"},
        )
        assert rev.status_code == 200 and rev.json()["status"] == "revoked"

        acc_rev = await client.post(
            f"/api/v1/customer/invitations/{reinv2_id}/accept",
            headers={"Authorization": f"Bearer {alias_token}"},
        )
        assert acc_rev.status_code == 409
        assert acc_rev.json()["error"]["code"] == "INVITATION_REVOKED"

        # 5. Đóng project -> không nhận được lời mời mới và mọi lời mời pending trả PROJECT_UNAVAILABLE
        inv_close = await client.post(
            f"/api/v1/business/projects/{prj_id}/invitations",
            headers={"Authorization": f"Bearer {mgr_token}"},
            json={"invited_email": "john.doe@gmail.com", "role": "CUSTOMER_MEMBER", "expires_in_hours": 24},
        )
        assert inv_close.status_code == 201
        close_res = await client.post(
            f"/api/v1/business/projects/{prj_id}/close",
            headers={"Authorization": f"Bearer {mgr_token}"},
        )
        assert close_res.status_code == 200 and close_res.json()["status"] == "CLOSED"

        acc_closed = await client.post(
            f"/api/v1/customer/invitations/{inv_close.json()['id']}/accept",
            headers={"Authorization": f"Bearer {alias_token}"},
        )
        assert acc_closed.status_code == 409
        assert acc_closed.json()["error"]["code"] == "PROJECT_UNAVAILABLE"

        # Request tiếp theo vào workspace của project đã đóng bị chặn 404
        ws_after_close = await client.get(
            f"/api/v1/customer/projects/{prj_id}/requests",
            headers={"Authorization": f"Bearer {exact_token}"},
        )
        assert ws_after_close.status_code == 404
