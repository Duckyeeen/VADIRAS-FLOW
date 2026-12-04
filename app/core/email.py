"""Dịch vụ gửi email xác minh tài khoản và khôi phục mật khẩu (tuyệt đối không ghi token thô ra nhật ký)."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from email.message import EmailMessage
import hashlib
import logging
import smtplib
from typing import Protocol

from .config import Settings

logger = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class OutboundEmail:
    """Thông điệp email chuẩn bị gửi đi."""

    to_email: str
    subject: str
    text_body: str
    template: str
    token: str | None = None


class EmailSender(Protocol):
    """Giao diện chung cho các bộ gửi email (in-memory, console noop, SMTP)."""

    async def send_email(self, message: OutboundEmail) -> None:
        """Thực hiện gửi một thông điệp email bất đồng bộ."""


def _mask_email_hash(email: str) -> str:
    return hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()[:12]


@dataclass
class InMemoryEmailSender:
    """Bộ gửi email lưu trong bộ nhớ dùng cho phát triển cục bộ và kiểm thử tự động."""

    sent_messages: list[OutboundEmail] = field(default_factory=list)

    async def send_email(self, message: OutboundEmail) -> None:
        self.sent_messages.append(message)
        # Chỉ ghi mã băm email và tên mẫu, tuyệt đối không ghi token thô hoặc đường dẫn chứa token
        logger.info(
            "email_queued_in_memory",
            extra={"email_hash": _mask_email_hash(message.to_email), "template": message.template},
        )

    def clear(self) -> None:
        self.sent_messages.clear()


class ConsoleNoopEmailSender:
    """Bộ gửi giả lập cho môi trường thử nghiệm không kết nối SMTP (không ghi token thô)."""

    async def send_email(self, message: OutboundEmail) -> None:
        logger.info(
            "email_dispatched_noop",
            extra={"email_hash": _mask_email_hash(message.to_email), "template": message.template},
        )


@dataclass(frozen=True, slots=True)
class SmtpEmailSender:
    """Bộ gửi email thật qua giao thức SMTP chạy trên luồng phụ không chặn vòng lặp sự kiện."""

    host: str
    port: int
    username: str
    password: str
    sender_email: str

    def _send_sync(self, message: OutboundEmail) -> None:
        mime = EmailMessage()
        mime["From"] = self.sender_email
        mime["To"] = message.to_email
        mime["Subject"] = message.subject
        mime.set_content(message.text_body)

        with smtplib.SMTP(self.host, self.port, timeout=15) as server:
            server.ehlo()
            if server.has_extn("starttls"):
                server.starttls()
                server.ehlo()
            if self.username and self.password:
                server.login(self.username, self.password)
            server.send_message(mime)

    async def send_email(self, message: OutboundEmail) -> None:
        await asyncio.to_thread(self._send_sync, message)
        logger.info(
            "email_dispatched_smtp",
            extra={"email_hash": _mask_email_hash(message.to_email), "template": message.template},
        )


_DEFAULT_IN_MEMORY_SENDER = InMemoryEmailSender()


def get_default_in_memory_email_sender() -> InMemoryEmailSender:
    """Trả về bộ đệm email dùng chung phục vụ kiểm thử và môi trường phát triển."""
    return _DEFAULT_IN_MEMORY_SENDER


def build_email_sender(settings: Settings) -> EmailSender:
    """Khởi tạo bộ gửi email tương ứng với biến cấu hình `EMAIL_PROVIDER`."""
    provider = settings.email_provider.strip().lower()
    if provider == "smtp":
        if not settings.smtp_host.strip():
            raise ValueError("Chưa cấu hình SMTP_HOST khi EMAIL_PROVIDER='smtp'.")
        return SmtpEmailSender(
            host=settings.smtp_host.strip(),
            port=settings.smtp_port,
            username=settings.smtp_user.strip(),
            password=settings.smtp_password,
            sender_email=settings.email_from.strip(),
        )
    if provider == "console_noop":
        return ConsoleNoopEmailSender()
    return _DEFAULT_IN_MEMORY_SENDER
