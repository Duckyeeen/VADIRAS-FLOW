"""Kiểm tra mỗi entrypoint worker tự đăng ký đầy đủ model và mapper SQLAlchemy."""

from __future__ import annotations

import subprocess
import sys


_CHECK_ENTRYPOINT = """
import importlib
import sys

from sqlalchemy.orm import configure_mappers

from app.db.base import Base

entrypoint = sys.argv[1]
expected_tables = set(sys.argv[2:])
importlib.import_module(entrypoint)
configure_mappers()
missing_tables = sorted(expected_tables.difference(Base.metadata.tables))
if missing_tables:
    raise SystemExit(f"{entrypoint}: missing tables: {missing_tables}")
print(f"{entrypoint}: registered {', '.join(sorted(expected_tables))}; mappers configured")
"""


def main() -> None:
    """Kiểm tra từng entrypoint trong tiến trình Python riêng để tránh import chéo."""
    checks = (
        ("app.modules.runtime.worker", "personal_workspaces", "projects", "workflow_runs"),
        ("app.modules.observability.outbox", "organizations", "personal_workspaces", "outbox_events"),
    )
    for entrypoint, *expected_tables in checks:
        subprocess.run(
            [sys.executable, "-c", _CHECK_ENTRYPOINT, entrypoint, *expected_tables],
            check=True,
        )


if __name__ == "__main__":
    main()
