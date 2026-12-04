"""Kiểm thử xác minh email, giới hạn gửi lại, đổi email và không chuẩn hóa alias Gmail."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
import sqlalchemy as sa
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Settings
from app.core.email import get_default_in_memory_email_sender
from app.db.session import create_engine_and_session_factory
from app.main import create_app
from app.modules.identity.models import EmailVerificationToken


@pytest.mark.asyncio
async def test_email_verification_lifecycle_and_email_change(
    db_and_session_factory: tuple[str, async_sessionmaker[AsyncSession]],
) -> None:
    database_url, session_factory = db_and_session_factory
    sender = get_default_in_memory_email_sender()
    sender.clear()

    settings = Settings(
        app_env="test",
        database_url=database_url,
        temporal_address="",
        jwt_secret_key="khoa_bi_mat_kiem_thu_cuc_bo_du_do_dai_32_ky_tu",
        email_provider="in_memory",
        email_verification_resend_cooldown_seconds=60,
    )
    app = create_app(settings=settings, session_factory=session_factory)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:  # type: ignore[arg-type]
        # 1. Đăng ký tài khoản độc lập -> nhận 202 trung tính, có email xác minh trong InMemoryEmailSender
        reg_res = await client.post(
            "/api/v1/auth/account/register",
            json={
                "full_name": "Người dùng Khách",
                "email": "User.Demo+1@gmail.com",
                "password": "MatKhauManhRatDai#2026",
            },
        )
        assert reg_res.status_code == 202
        assert len(sender.sent_messages) == 1
        first_email = sender.sent_messages[-1]
        assert first_email.to_email == "user.demo+1@gmail.com"
        assert first_email.token

        # 2. Đăng nhập khi chưa xác minh email vẫn lấy được token user_access
        login_res = await client.post(
            "/api/v1/auth/account/login",
            json={"email": "user.demo+1@gmail.com", "password": "MatKhauManhRatDai#2026"},
        )
        assert login_res.status_code == 200
        user_token = login_res.json()["access_token"]

        # Chưa xác minh email -> danh sách thông báo rỗng cùng cờ verification_required=True
        notif_before = await client.get(
            "/api/v1/customer/invitations",
            headers={"Authorization": f"Bearer {user_token}"},
        )
        assert notif_before.status_code == 200
        assert notif_before.json() == {
            "email_verified": False,
            "verification_required": True,
            "items": [],
        }

        # 3. Gửi lại ngay lập tức bị chặn rate-limit 429
        resend_too_fast = await client.post(
            "/api/v1/auth/email-verification/resend",
            headers={"Authorization": f"Bearer {user_token}"},
        )
        assert resend_too_fast.status_code == 429
        assert resend_too_fast.json()["error"]["code"] == "EMAIL_VERIFICATION_RATE_LIMITED"

        # 4. Xác minh thành công bằng token một lần
        verify_res = await client.post(
            "/api/v1/auth/email-verification/verify",
            json={"token": first_email.token},
        )
        assert verify_res.status_code == 200
        assert verify_res.json()["email_verified"] is True

        # Dùng lại token đã dùng -> bị chặn 409 EMAIL_VERIFICATION_TOKEN_USED
        reuse_res = await client.post(
            "/api/v1/auth/email-verification/verify",
            json={"token": first_email.token},
        )
        assert reuse_res.status_code == 409
        assert reuse_res.json()["error"]["code"] == "EMAIL_VERIFICATION_TOKEN_USED"

        # 5. Đổi email -> email_verified bị reset về False và phát hành token mới cho email mới
        change_res = await client.patch(
            "/api/v1/auth/account/email",
            headers={"Authorization": f"Bearer {user_token}"},
            json={"new_email": "New.Email@Client.Local", "current_password": "MatKhauManhRatDai#2026"},
        )
        assert change_res.status_code == 200
        assert change_res.json()["email"] == "new.email@client.local"
        assert change_res.json()["email_verified"] is False
        new_token = sender.sent_messages[-1].token
        assert new_token

        # Giả lập token hết hạn trong DB -> verify báo 400 EMAIL_VERIFICATION_TOKEN_EXPIRED
        async with session_factory() as session:
            await session.execute(
                sa.update(EmailVerificationToken)
                .where(EmailVerificationToken.email == "new.email@client.local")
                .values(expires_at=datetime.now(timezone.utc) - timedelta(minutes=5))
            )
            await session.commit()

        expired_res = await client.post(
            "/api/v1/auth/email-verification/verify",
            json={"token": new_token},
        )
        assert expired_res.status_code == 400
        assert expired_res.json()["error"]["code"] == "EMAIL_VERIFICATION_TOKEN_EXPIRED"
