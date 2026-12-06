"""Nạp 3 công ty demo vào database của backend.

Chạy ở thư mục gốc dự án (đã chạy `alembic upgrade head`):
    python -m scripts.seed_demo_companies

Cần biến môi trường DATABASE_URL (đọc từ .env nếu có python-dotenv), ví dụ:
    postgresql+asyncpg://vadiras:vadiras_dev_password@localhost:5432/vadiras_flow
    sqlite+aiosqlite:///./vadiras.db
Nếu scripts/seed_demo.py của nhóm tạo session theo cách khác, chỉ cần gọi
`await seed_demo_companies(session)` ở chỗ đó.
"""
from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

try:
    from dotenv import load_dotenv

    load_dotenv(ROOT / ".env")
except ImportError:
    pass

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.config import get_settings
from data.seeds.demo_companies_seed import seed_demo_companies


async def main() -> None:
    url = os.getenv("DATABASE_URL") or get_settings().database_url
    if not url:
        raise SystemExit("Thiếu DATABASE_URL (đặt trong .env hoặc biến môi trường).")
    engine = create_async_engine(url)
    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    try:
        async with session_factory() as session:
            summaries = await seed_demo_companies(session)
    finally:
        await engine.dispose()

    print(f"Đã nạp {len(summaries)} công ty demo:")
    for s in summaries:
        print(
            f"- {s.slug}: {s.departments} phòng ban | {s.users} tài khoản | "
            f"{s.requests} yêu cầu | {s.workflows} quy trình | "
            f"{s.memory_items} mục tri thức | {s.sla_policies} chính sách SLA"
        )
    print("Mật khẩu demo được cấu hình qua DEMO_DEV_PASSWORD.")


if __name__ == "__main__":
    asyncio.run(main())
