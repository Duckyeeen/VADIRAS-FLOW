"""Hàm khởi tạo nhà cung cấp AI dựa trên cấu hình môi trường hiện tại."""

from __future__ import annotations

from app.core.config import Settings
from app.core.errors import AppError

from .base import LLMProvider
from .gemini import GeminiProvider
from .mock_provider import MockLLMProvider
from .openai_compat import OpenAICompatProvider


def build_llm_provider(settings: Settings) -> LLMProvider:
    """Chọn nhà cung cấp AI tương ứng theo biến `LLM_PROVIDER` (mặc định dùng `mock`)."""
    provider_kind = settings.llm_provider.strip().lower()
    if provider_kind == "mock":
        return MockLLMProvider(model_name=settings.llm_model or "mock-default")
    if provider_kind in {"gemini", "google", "google_gemini"}:
        api_key = (
            settings.google_api_key
            or settings.gemini_api_key
            or settings.llm_api_key
        )
        model_name = (
            settings.gemini_model
            if settings.llm_model in {"", "mock-default"}
            else settings.llm_model
        )
        return GeminiProvider(
            api_key=api_key,
            model_name=model_name or "gemini-2.5-flash",
            timeout_seconds=settings.llm_timeout_seconds,
        )
    if provider_kind == "openai_compat":
        return OpenAICompatProvider(
            base_url=settings.llm_api_base_url,
            api_key=settings.llm_api_key,
            model_name=settings.llm_model,
            timeout_seconds=settings.llm_timeout_seconds,
        )
    raise AppError(
        code="UNSUPPORTED_LLM_PROVIDER",
        message=f"Nhà cung cấp AI `{settings.llm_provider}` chưa được hỗ trợ.",
        status_code=500,
    )
