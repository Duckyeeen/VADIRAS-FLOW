"""Tự động khởi tạo cấu trúc bảng và dữ liệu demo cho môi trường serverless (Vercel)."""

from __future__ import annotations

import asyncio

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.core.config import Settings
from app.db.base import Base
from app.db.mixins import deterministic_uuid_scope

# Nạp trước toàn bộ mô hình bảng giống alembic/env.py để Base.metadata đầy đủ
import app.modules.ai_intelligence.models  # noqa: F401
import app.modules.connectors.models  # noqa: F401
import app.modules.governance.models  # noqa: F401
import app.modules.identity.models  # noqa: F401
import app.modules.memory.models  # noqa: F401
import app.modules.observability.models  # noqa: F401
import app.modules.personal.models  # noqa: F401
import app.modules.projects.models  # noqa: F401
import app.modules.requests.models  # noqa: F401
import app.modules.verification.models  # noqa: F401
import app.modules.workflows.models  # noqa: F401

_init_lock = asyncio.Lock()
_initialized_urls: set[str] = set()


async def ensure_database_initialized(
    engine: AsyncEngine,
    session_factory: async_sessionmaker[AsyncSession],
    settings: Settings,
) -> None:
    """Đảm bảo bảng CSDL đã tồn tại và có dữ liệu demo ban đầu (chạy lặp an toàn)."""
    if settings.database_url in _initialized_urls:
        return

    async with _init_lock:
        if settings.database_url in _initialized_urls:
            return

        is_postgres = not settings.database_url.startswith("sqlite")
        if is_postgres:
            # Khóa tư vấn PostgreSQL ngăn race-condition khi nhiều instance serverless khởi động cùng lúc trên DB mới
            async with engine.connect() as lock_conn:
                await lock_conn.execute(sa.text("SELECT pg_advisory_lock(20260401)"))
                try:
                    await _create_tables_and_seed(engine, session_factory, settings)
                finally:
                    await lock_conn.execute(sa.text("SELECT pg_advisory_unlock(20260401)"))
        else:
            await _create_tables_and_seed(engine, session_factory, settings)

        _initialized_urls.add(settings.database_url)


async def _create_tables_and_seed(
    engine: AsyncEngine,
    session_factory: async_sessionmaker[AsyncSession],
    settings: Settings,
) -> None:
    """Tạo bảng còn thiếu và nạp dữ liệu demo ban đầu một cách an toàn."""
    async with engine.begin() as conn:
        has_users = await conn.run_sync(
            lambda sync_conn: sa.inspect(sync_conn).has_table("users")
        )
        if not has_users:
            await conn.run_sync(Base.metadata.create_all)

    if settings.demo_mode:
        async with session_factory() as session:
            org_count = (
                await session.execute(sa.text("SELECT COUNT(*) FROM organizations"))
            ).scalar_one()
            if org_count == 0:
                from data.seeds.demo_companies_seed import seed_demo_companies
                from data.seeds.demo_seed import seed_demo_data

                with deterministic_uuid_scope():
                    await seed_demo_data(session)
                    await seed_demo_companies(session)
