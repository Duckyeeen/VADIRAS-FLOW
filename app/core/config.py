"""Quản lý cấu hình ứng dụng từ biến môi trường một cách an toàn."""

from __future__ import annotations

from functools import lru_cache

from pydantic import Field, field_validator, model_validator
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

    # Danh sách các địa chỉ giao diện web được phép gọi API (phân cách bằng dấu phẩy)
    cors_allowed_origins: str = "http://localhost:3000,http://localhost:5173"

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

    # --- Cấu hình thẻ đăng nhập JWT ---
    jwt_secret_key: str = "chi_dung_cho_phat_trien_cuc_bo_khong_dung_o_moi_truong_that_32ky_tu"
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = Field(default=30, ge=5, le=120)
    jwt_refresh_token_expire_days: int = Field(default=7, ge=1, le=30)
    jwt_issuer: str = "vadiras-flow"
    jwt_audience: str = "vadiras-flow-api"

    # --- Cấu hình nhà cung cấp AI (mặc định dùng bộ giả lập, không gắn cứng một hãng) ---
    llm_provider: str = "mock"
    llm_model: str = "mock-default"
    llm_api_base_url: str = ""
    llm_api_key: str = ""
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

    # --- Giới hạn tần suất chống dò mật khẩu / spam xác thực ---
    auth_rate_limit_enabled: bool = True
    auth_rate_limit_max_attempts: int = Field(default=10, ge=1, le=500)
    auth_rate_limit_window_seconds: int = Field(default=60, ge=1, le=3600)

    def get_github_allowed_repos_list(self) -> list[str]:
        """Tách chuỗi `github_allowed_repos` thành danh sách tên kho hợp lệ."""
        return [repo.strip() for repo in self.github_allowed_repos.split(",") if repo.strip()]

    @field_validator("cors_allowed_origins")
    @classmethod
    def validate_cors_origins(cls, value: str) -> str:
        """Kiểm tra danh sách nguồn giao diện hợp lệ và chặn ký tự đại diện `*` ở bất kỳ phần tử nào."""
        cleaned = value.strip()
        origins = [item.strip() for item in cleaned.split(",") if item.strip()]
        if not origins or any("*" in item for item in origins):
            raise ValueError("Không được phép cấu hình wildcard `*` trong CORS_ALLOWED_ORIGINS vì lý do bảo mật.")
        return cleaned

    @model_validator(mode="after")
    def validate_production_safety(self) -> Settings:
        """Chặn khởi động nếu chạy ở môi trường production hoặc tắt demo_mode mà vẫn dùng khóa mặc định."""
        env_norm = self.app_env.strip().lower()
        is_prod = env_norm in {"production", "prod"}
        is_strict = is_prod or not self.demo_mode
        if not is_strict:
            return self

        default_jwt = "chi_dung_cho_phat_trien_cuc_bo_khong_dung_o_moi_truong_that_32ky_tu"
        default_wh = "chi_dung_kiem_thu_cuc_bo_khong_dung_that"
        if self.jwt_secret_key == default_jwt or len(self.jwt_secret_key.strip()) < 32:
            raise ValueError("JWT_SECRET_KEY không được dùng giá trị mặc định và phải dài tối thiểu 32 ký tự ở môi trường production.")
        require_prod_webhook = not self.demo_mode or self.github_connector_mode.strip().lower() != "mock"
        if require_prod_webhook and (
            self.github_webhook_secret == default_wh or len(self.github_webhook_secret.strip()) < 16
        ):
            raise ValueError("GITHUB_WEBHOOK_SECRET không được dùng giá trị mặc định và phải dài tối thiểu 16 ký tự ở môi trường production.")
        if self.github_api_base_url and not self.github_api_base_url.strip().lower().startswith("https://"):
            raise ValueError("GITHUB_API_BASE_URL phải sử dụng giao thức HTTPS ở môi trường production.")
        if self.llm_api_base_url and not self.llm_api_base_url.strip().lower().startswith("https://"):
            raise ValueError("LLM_API_BASE_URL phải sử dụng giao thức HTTPS ở môi trường production.")
        return self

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
