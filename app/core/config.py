"""Quản lý cấu hình ứng dụng từ biến môi trường một cách an toàn."""

from __future__ import annotations

from functools import lru_cache
import os

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Tập hợp các thông số cấu hình hệ thống được nạp từ biến môi trường hoặc tệp `.env`.

    Lớp này tách biệt hoàn toàn cấu hình chạy thực tế khỏi mã nguồn, đồng thời
    ngăn chặn việc cấu hình sai quy tắc an toàn như mở rộng CORS tùy tiện.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # --- Thông tin ứng dụng web ---
    app_name: str = "VADIRAS FLOW"
    app_env: str = "development"
    app_host: str = "0.0.0.0"
    app_port: int = 8000
    log_level: str = "INFO"
    demo_mode: bool = True
    demo_auto_verify_email: bool = False
    auto_init_db: bool = False

    # Danh sách các địa chỉ giao diện web được phép gọi API (phân cách bằng dấu phẩy)
    cors_allowed_origins: str = "http://localhost:3000,http://localhost:5173"
    # Biểu thức chính quy cho các Preview/Production domain (ví dụ Vercel: https://.*\.vercel\.app)
    cors_allowed_origin_regex: str = ""

    # --- Kết nối cơ sở dữ liệu ---
    database_url: str = Field(
        default="sqlite+aiosqlite:///./vadiraflow_dev.db",
        description="Chuỗi kết nối cơ sở dữ liệu bất đồng bộ cho PostgreSQL hoặc SQLite cục bộ.",
    )
    database_echo: bool = False

    # --- Cấu hình máy chủ điều phối quy trình Temporal ---
    temporal_address: str = "localhost:7233"
    temporal_namespace: str = "default"
    temporal_task_queue: str = "vadiras-flow-main"
    temporal_local_fallback_enabled: bool = False

    # --- Cấu hình thẻ đăng nhập JWT ---
    jwt_secret_key: str = "chi_dung_cho_phat_trien_cuc_bo_khong_dung_o_moi_truong_that_32ky_tu"
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = Field(default=30, ge=5, le=120)
    jwt_refresh_token_expire_days: int = Field(default=7, ge=1, le=30)
    jwt_issuer: str = "vadiras-flow"
    jwt_audience: str = "vadiras-flow-api"

    # --- Cấu hình nhà cung cấp AI (mặc định dùng bộ giả lập, hỗ trợ Gemini / OpenAI-compat) ---
    llm_provider: str = "mock"
    llm_model: str = "mock-default"
    llm_api_base_url: str = ""
    llm_api_key: str = ""
    google_api_key: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    llm_timeout_seconds: int = Field(default=30, ge=1, le=300)
    llm_max_repair_attempts: int = Field(default=2, ge=0, le=5)

    # --- Giới hạn an toàn cho nhóm trợ lý AI ---
    swarm_max_concurrent: int = Field(default=4, ge=1, le=10)
    swarm_max_rounds: int = Field(default=2, ge=1, le=5)

    # --- Cấu hình kết nối GitHub ---
    github_connector_mode: str = "mock"
    github_app_id: str = ""
    github_installation_id: str = ""
    github_private_key_path: str = ""
    github_private_key_pem: str = ""
    github_api_base_url: str = "https://api.github.com"
    github_webhook_secret: str = "chi_dung_kiem_thu_cuc_bo_khong_dung_that"
    github_allowed_repos: str = "Duckyeeen/VADIRAS-FLOW"

    # --- Cấu hình phạm vi dự án Business/Customer & chuyển đổi tương thích ---
    customer_project_scope_enforced: bool = True
    legacy_customer_ref_fallback_enabled: bool = False

    # --- Cấu hình gửi email xác minh tài khoản & khôi phục mật khẩu ---
    email_provider: str = "in_memory"
    smtp_host: str = ""
    smtp_port: int = Field(default=587, ge=1, le=65535)
    smtp_user: str = ""
    smtp_password: str = ""
    email_from: str = "no-reply@vadiras.local"
    email_verification_url_base: str = "http://localhost:5173/verify-email"
    password_reset_url_base: str = "http://localhost:5173/reset-password"
    email_verification_expire_hours: int = Field(default=24, ge=1, le=168)
    email_verification_resend_cooldown_seconds: int = Field(default=60, ge=0, le=3600)
    password_reset_expire_minutes: int = Field(default=30, ge=5, le=1440)

    # --- Cấu hình không gian Personal & chính sách lưu trữ ---
    personal_deletion_retention_days: int = Field(default=30, ge=1, le=365)

    def get_github_allowed_repos_list(self) -> list[str]:
        """Tách chuỗi `github_allowed_repos` thành danh sách tên kho hợp lệ."""
        return [repo.strip() for repo in self.github_allowed_repos.split(",") if repo.strip()]

    @field_validator("database_url")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        """Chuẩn hóa URL PostgreSQL cloud (Neon/Vercel Storage) và chuyển SQLite mặc định sang `/tmp` trên Vercel."""
        cleaned = value.strip()
        if cleaned == "sqlite+aiosqlite:///./vadiraflow_dev.db":
            cloud_pg_url = (
                os.getenv("POSTGRES_URL")
                or os.getenv("POSTGRES_PRISMA_URL")
                or os.getenv("NEON_DATABASE_URL")
                or ""
            ).strip()
            if cloud_pg_url:
                cleaned = cloud_pg_url
            elif os.getenv("VERCEL"):
                return "sqlite+aiosqlite:////tmp/vadiraflow_demo.db"
        if cleaned.startswith("postgres://"):
            return "postgresql+asyncpg://" + cleaned[len("postgres://") :]
        if cleaned.startswith("postgresql://"):
            return "postgresql+asyncpg://" + cleaned[len("postgresql://") :]
        return cleaned

    def should_auto_init_db(self) -> bool:
        """Trả về `True` khi ứng dụng cần tự tạo bảng và nạp dữ liệu demo lúc khởi động."""
        return bool(self.auto_init_db or os.getenv("VERCEL"))

    def is_vercel_local_temporal_default(self) -> bool:
        """Trả về `True` khi chạy trên Vercel mà không cấu hình máy chủ Temporal ngoài."""
        return bool(
            os.getenv("VERCEL")
            and self.temporal_address.strip() in {"", "localhost:7233", "127.0.0.1:7233"}
        )

    def should_use_local_workflow_fallback(self) -> bool:
        """Bật trình thực thi quy trình cục bộ khi cấu hình rõ hoặc chạy serverless trên Vercel."""
        return bool(self.temporal_local_fallback_enabled or self.is_vercel_local_temporal_default())

    def should_auto_verify_email(self) -> bool:
        """Tự động xác minh email khi bật cờ demo hoặc chạy demo trên Vercel chưa có SMTP."""
        if self.demo_auto_verify_email:
            return True
        return bool(os.getenv("VERCEL") and self.demo_mode and self.email_provider == "in_memory")

    def get_cors_origin_regex(self) -> str | None:
        """Trả về regex CORS cấu hình sẵn, mặc định mở `*.vercel.app` khi chạy trên Vercel."""
        if self.cors_allowed_origin_regex:
            return self.cors_allowed_origin_regex
        if os.getenv("VERCEL"):
            return r"https://.*\.vercel\.app"
        return None

    @field_validator("cors_allowed_origins")
    @classmethod
    def validate_cors_origins(cls, value: str) -> str:
        """Kiểm tra danh sách nguồn giao diện hợp lệ và chặn ký tự đại diện `*`."""
        cleaned = value.strip()
        if cleaned == "*":
            raise ValueError("Không được phép đặt CORS_ALLOWED_ORIGINS='*' vì lý do bảo mật.")
        return cleaned

    @field_validator("cors_allowed_origin_regex")
    @classmethod
    def validate_cors_origin_regex(cls, value: str) -> str:
        """Chặn regex mở toàn bộ domain (`.*`) khi cấu hình CORS trên môi trường cloud."""
        cleaned = value.strip()
        if cleaned in {"*", ".*", "^.*$"}:
            raise ValueError("Không được phép đặt CORS_ALLOWED_ORIGIN_REGEX mở toàn bộ domain.")
        return cleaned

    def get_cors_origins_list(self) -> list[str]:
        """Tách chuỗi `cors_allowed_origins` thành danh sách địa chỉ hoàn chỉnh.

        Đầu vào: đọc từ thuộc tính `cors_allowed_origins`.
        Đầu ra: danh sách các chuỗi địa chỉ đã bỏ khoảng trắng dư.
        """
        return [origin.strip() for origin in self.cors_allowed_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Trả về đối tượng cấu hình dùng chung đã lưu trong bộ nhớ đệm.

    Khi chạy kiểm thử với cấu hình khác nhau, có thể gọi `get_settings.cache_clear()`
    để nạp lại giá trị mới từ biến môi trường.
    """
    return Settings()
