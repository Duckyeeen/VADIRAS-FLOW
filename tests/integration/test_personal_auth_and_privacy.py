"""Kiểm thử đăng ký Personal chống dò email, xác minh email, khôi phục mật khẩu, context switcher và privacy."""

from __future__ import annotations

import pytest
import sqlalchemy as sa
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings
from app.core.email import get_default_in_memory_email_sender
from app.main import create_app


@pytest.mark.asyncio
async def test_personal_auth_anti_enumeration_password_reset_contexts_and_privacy(
    seeded_env: dict[str, object],
) -> None:
    session_factory: async_sessionmaker[AsyncSession] = seeded_env["session_factory"]  # type: ignore[assignment]
    base_settings: Settings = seeded_env["settings"]  # type: ignore[assignment]
    password = str(seeded_env["password"])
    # Thử cả app_env="production" để xác nhận đăng ký Personal hoạt động khi đã có email verification
    settings = Settings(
        app_env="production",
        database_url=base_settings.database_url,
        temporal_address="",
        jwt_secret_key=base_settings.jwt_secret_key,
        email_provider="in_memory",
        email_verification_resend_cooldown_seconds=60,
        personal_deletion_retention_days=30,
    )
    app = create_app(settings=settings, session_factory=session_factory)
    sender = get_default_in_memory_email_sender()
    sender.clear()

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:  # type: ignore[arg-type]
        # 1. Đăng ký Personal (không cần Membership) + đăng ký trùng email -> cùng 202 trung tính
        reg1 = await client.post(
            "/api/v1/auth/personal/register",
            json={
                "full_name": "Lan Personal",
                "email": "lan.personal@example.com",
                "password": "MatKhauPersonal#2026",
            },
        )
        assert reg1.status_code == 202
        ver_token = sender.sent_messages[-1].token
        assert ver_token

        reg_dup = await client.post(
            "/api/v1/auth/personal/register",
            json={
                "full_name": "Ai Do",
                "email": "lan.personal@example.com",
                "password": "MatKhauKhacDai#2026",
            },
        )
        assert reg_dup.status_code == 202
        assert reg_dup.json()["message"] == reg1.json()["message"]

        # 2. Đăng nhập khi chưa xác minh email -> bị chặn 403 EMAIL_VERIFICATION_REQUIRED khi tạo request
        login1 = await client.post(
            "/api/v1/auth/personal/login",
            json={"email": "lan.personal@example.com", "password": "MatKhauPersonal#2026"},
        )
        assert login1.status_code == 200
        tok1 = login1.json()["access_token"]
        ref1 = login1.json()["refresh_token"]

        blocked_unverified = await client.post(
            "/api/v1/personal/requests",
            headers={"Authorization": f"Bearer {tok1}"},
            json={"title": "Chưa xác minh", "description": "Không thể tạo trước khi verify."},
        )
        assert blocked_unverified.status_code == 403
        assert blocked_unverified.json()["error"]["code"] == "EMAIL_VERIFICATION_REQUIRED"

        # Xác minh email thành công
        ver_res = await client.post("/api/v1/auth/email-verification/verify", json={"token": ver_token})
        assert ver_res.status_code == 200

        # Kiểm tra /auth/contexts: Personal-only user không có org hoặc customer_project nào
        ctx_res = await client.get("/api/v1/auth/contexts", headers={"Authorization": f"Bearer {tok1}"})
        assert ctx_res.status_code == 200
        ctx_body = ctx_res.json()
        assert ctx_body["personal_workspace"] is not None
        assert ctx_body["organizations"] == []
        assert ctx_body["customer_projects"] == []

        # Tạo request cá nhân thành công sau khi verify
        req_res = await client.post(
            "/api/v1/personal/requests",
            headers={"Authorization": f"Bearer {tok1}"},
            json={"title": "Việc cá nhân", "description": "Liên hệ lan@example.com hoặc 0901234567."},
        )
        assert req_res.status_code == 201
        assert "[EMAIL_DA_AN]" in req_res.json()["sanitized_description"]

        # 3. Refresh token xoay vòng và logout thu hồi token
        ref_res = await client.post("/api/v1/auth/personal/refresh", json={"refresh_token": ref1})
        assert ref_res.status_code == 200
        new_ref = ref_res.json()["refresh_token"]

        # Dùng lại ref1 cũ -> phát hiện reuse -> thu hồi toàn bộ phiên
        reuse_res = await client.post("/api/v1/auth/personal/refresh", json={"refresh_token": ref1})
        assert reuse_res.status_code == 401
        assert reuse_res.json()["error"]["code"] == "REFRESH_TOKEN_REUSED"

        # Phiên new_ref cũng đã bị thu hồi theo
        after_reuse = await client.post("/api/v1/auth/personal/refresh", json={"refresh_token": new_ref})
        assert after_reuse.status_code == 401

        # 4. Quên mật khẩu -> token 1 lần đặt lại mật khẩu -> mật khẩu cũ sai, mật khẩu mới đúng
        sender.clear()
        reset_req = await client.post(
            "/api/v1/auth/password-reset/request",
            json={"email": "lan.personal@example.com"},
        )
        assert reset_req.status_code == 202
        reset_tok = sender.sent_messages[-1].token
        assert reset_tok

        reset_confirm = await client.post(
            "/api/v1/auth/password-reset/confirm",
            json={"token": reset_tok, "new_password": "MatKhauMoiRatManh#2026"},
        )
        assert reset_confirm.status_code == 200

        old_pw_login = await client.post(
            "/api/v1/auth/personal/login",
            json={"email": "lan.personal@example.com", "password": "MatKhauPersonal#2026"},
        )
        assert old_pw_login.status_code == 401

        new_pw_login = await client.post(
            "/api/v1/auth/personal/login",
            json={"email": "lan.personal@example.com", "password": "MatKhauMoiRatManh#2026"},
        )
        assert new_pw_login.status_code == 200
        tok2 = new_pw_login.json()["access_token"]

        # 5. Export dữ liệu cá nhân & History cá nhân
        hist_res = await client.get("/api/v1/personal/history", headers={"Authorization": f"Bearer {tok2}"})
        assert hist_res.status_code == 200
        assert len(hist_res.json()["items"]) >= 2

        exp_res = await client.post("/api/v1/personal/privacy/export", headers={"Authorization": f"Bearer {tok2}"})
        assert exp_res.status_code == 201
        assert len(exp_res.json()["bundle"]["requests"]) == 1

        # 6. Dual-Context: một nhân viên Doanh nghiệp tạo thêm PersonalWorkspace,
        #    rồi yêu cầu xóa Personal -> KHÔNG làm mất tài khoản hay Membership doanh nghiệp!
        emp_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "employee@vadiras.local", "password": password},
        )
        emp_token = emp_login.json()["access_token"]
        emp_uid = (
            await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {emp_token}"})
        ).json()["user_id"]

        from app.modules.personal.models import PersonalWorkspace

        async with session_factory() as session:
            session.add(PersonalWorkspace(user_id=emp_uid, name="Không gian của Nhân viên", is_active=True))
            await session.commit()

        # Chuyển ngữ cảnh từ Enterprise sang Personal qua /auth/contexts/switch
        switch_res = await client.post(
            "/api/v1/auth/contexts/switch",
            headers={"Authorization": f"Bearer {emp_token}"},
            json={"target_scope": "personal"},
        )
        assert switch_res.status_code == 200
        emp_personal_tok = switch_res.json()["access_token"]

        del_emp_personal = await client.post(
            "/api/v1/personal/privacy/delete-request",
            headers={"Authorization": f"Bearer {emp_personal_tok}"},
            json={"confirm_phrase": "DELETE"},
        )
        assert del_emp_personal.status_code == 200
        assert del_emp_personal.json()["workspace_deactivated"] is True
        assert del_emp_personal.json()["user_account_preserved"] is True

        # Personal token của nhân viên bị chặn ngay ở request kế tiếp, nhưng Enterprise API vẫn hoạt động!
        assert (
            await client.get("/api/v1/personal/me", headers={"Authorization": f"Bearer {emp_personal_tok}"})
        ).status_code == 401
        assert (
            await client.get("/api/v1/departments", headers={"Authorization": f"Bearer {emp_token}"})
        ).status_code == 200
