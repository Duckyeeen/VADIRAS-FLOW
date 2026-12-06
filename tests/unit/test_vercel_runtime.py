"""Kiểm thử cấu hình triển khai và vận hành serverless trên Vercel cho VADIRAS FLOW."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import Settings
from app.main import create_app

REPO_ROOT = Path(__file__).resolve().parent.parent.parent


def test_vercel_json_and_entrypoint_valid() -> None:
    """Xác nhận `vercel.json` cấu hình đúng Static CDN (`frontend/dist`) + Serverless (`api/index.py`)."""
    import api.index as vercel_entry

    assert vercel_entry.app is not None

    config = json.loads((REPO_ROOT / "vercel.json").read_text(encoding="utf-8"))
    assert config.get("framework") is None
    assert config.get("outputDirectory") == "frontend/dist"
    assert "api/index.py" in config.get("functions", {})

    rewrites = config.get("rewrites", [])
    destinations = {(item["source"], item["destination"]) for item in rewrites}
    assert ("/api/(.*)", "/api/index.py") in destinations
    assert ("/health/(.*)", "/api/index.py") in destinations
    assert any(item["destination"] == "/index.html" for item in rewrites)


def test_vercel_entrypoint_imports_without_optional_heavy_packages() -> None:
    """Xác nhận `api.index` nạp thành công khi thiếu `temporalio`, `pgvector`, `openai`, `rank_bm25`."""
    probe = (
        "import sys\n"
        "for mod in ('temporalio', 'temporalio.client', 'temporalio.service', "
        "'temporalio.exceptions', 'pgvector', 'pgvector.sqlalchemy', 'openai', 'rank_bm25'):\n"
        "    sys.modules[mod] = None\n"
        "import api.index\n"
        "assert api.index.app is not None\n"
        "print('OK')\n"
    )
    proc = subprocess.run(
        [sys.executable, "-c", probe],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, f"stderr={proc.stderr}\nstdout={proc.stdout}"
    assert "OK" in proc.stdout


def test_settings_vercel_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    """Khi chạy trên Vercel không khai báo env var bổ sung, các cờ fallback demo tự bật an toàn."""
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("POSTGRES_URL", raising=False)
    monkeypatch.delenv("POSTGRES_PRISMA_URL", raising=False)
    monkeypatch.delenv("NEON_DATABASE_URL", raising=False)
    settings = Settings(_env_file=None)

    assert settings.database_url == "sqlite+aiosqlite:////tmp/vadiraflow_demo.db"
    assert settings.should_auto_init_db() is True
    assert settings.should_use_local_workflow_fallback() is True
    assert settings.should_auto_verify_email() is True
    assert settings.get_cors_origin_regex() == r"https://.*\.vercel\.app"


def test_settings_picks_up_vercel_postgres_url(monkeypatch: pytest.MonkeyPatch) -> None:
    """Khi gắn Neon / Vercel Storage (`POSTGRES_URL`), backend tự động chuyển sang `postgresql+asyncpg://`."""
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv(
        "POSTGRES_URL",
        "postgres://neondb_owner:secret@ep-demo.us-east-1.aws.neon.tech/neondb?sslmode=require",
    )
    settings = Settings(_env_file=None)

    assert settings.database_url == (
        "postgresql+asyncpg://neondb_owner:secret@ep-demo.us-east-1.aws.neon.tech/neondb?sslmode=require"
    )
    assert settings.should_auto_init_db() is True


@pytest.mark.asyncio
async def test_vercel_fullstack_api_lifecycle(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    """Kiểm thử toàn trình ở chế độ Vercel: auto-init DB -> health -> login -> AI -> workflow run."""
    monkeypatch.setenv("VERCEL", "1")
    db_path = tmp_path / "vercel_e2e.db"
    settings = Settings(
        _env_file=None,
        database_url=f"sqlite+aiosqlite:///{db_path.as_posix()}",
    )
    app = create_app(settings=settings)

    async with app.router.lifespan_context(app):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
            live = await client.get("/health/live")
            assert live.status_code == 200
            assert live.json() == {"status": "ok"}

            ready = await client.get("/health/ready")
            assert ready.status_code == 200
            assert ready.json()["checks"] == {"database": "up", "temporal": "local_fallback"}

            login = await client.post(
                "/api/v1/auth/login",
                json={"login_code": "SVT-M-0001", "password": "VadirasDemo#2026"},
            )
            assert login.status_code == 200
            token = login.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}

            reqs_res = await client.get("/api/v1/requests?page_size=20", headers=headers)
            assert reqs_res.status_code == 200
            items = reqs_res.json()["items"]
            assert len(items) > 0
            req1 = next((r for r in items if r.get("request_number") == "REQ-SV-0001"), items[-1])
            req_id = req1["id"]

            an_res = await client.post(f"/api/v1/requests/{req_id}/analyze", headers=headers)
            assert an_res.status_code in (200, 202)

            wfs_res = await client.get("/api/v1/workflows", headers=headers)
            assert wfs_res.status_code == 200
            wfs = wfs_res.json()["items"]
            wf_inc = next((w for w in wfs if w.get("request_type") == "INCIDENT"), wfs[0])
            ver_id = wf_inc.get("published_version_id")
            if not ver_id:
                wf_det = (await client.get(f"/api/v1/workflows/{wf_inc['id']}", headers=headers)).json()
                vers = wf_det.get("versions") or []
                pub = [v for v in vers if v.get("status") == "PUBLISHED"]
                ver_id = (pub[0] if pub else vers[0])["id"]

            run_res = await client.post(
                "/api/v1/workflow-runs",
                headers={**headers, "Idempotency-Key": str(uuid4())},
                json={
                    "request_id": req_id,
                    "workflow_version_id": ver_id,
                    "trigger_input": {"source": "vercel_test"},
                },
            )
            assert run_res.status_code in (200, 201, 202)
            run_data = run_res.json()
            assert len(run_data.get("node_runs") or []) > 0
            assert run_data["status"] in {"COMPLETED", "WAITING_APPROVAL", "WAITING_EVENT", "RUNNING"}

            # Kiểm tra đăng ký tài khoản cá nhân tự xác minh email trên Vercel demo mode
            reg_email = f"vercel-user-{uuid4().hex[:8]}@example.com"
            reg_res = await client.post(
                "/api/v1/auth/personal/register",
                json={
                    "email": reg_email,
                    "full_name": "Vercel Test User",
                    "password": "StrongPassword#2026",
                },
            )
            assert reg_res.status_code in (200, 201, 202)

            personal_login = await client.post(
                "/api/v1/auth/personal/login",
                json={"email": reg_email, "password": "StrongPassword#2026"},
            )
            assert personal_login.status_code == 200
            assert personal_login.json().get("access_token")


@pytest.mark.asyncio
async def test_vercel_cross_instance_jwt_consistency(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    """JWT cấp từ serverless instance A phải hợp lệ trên instance B (chung deterministic demo UUID)."""
    monkeypatch.setenv("VERCEL", "1")
    settings_a = Settings(
        _env_file=None,
        database_url=f"sqlite+aiosqlite:///{(tmp_path / 'instance_a.db').as_posix()}",
    )
    settings_b = Settings(
        _env_file=None,
        database_url=f"sqlite+aiosqlite:///{(tmp_path / 'instance_b.db').as_posix()}",
    )
    app_a = create_app(settings=settings_a)
    app_b = create_app(settings=settings_b)

    async with app_a.router.lifespan_context(app_a), app_b.router.lifespan_context(app_b):
        async with (
            AsyncClient(transport=ASGITransport(app=app_a), base_url="http://inst-a") as client_a,
            AsyncClient(transport=ASGITransport(app=app_b), base_url="http://inst-b") as client_b,
        ):
            login = await client_a.post(
                "/api/v1/auth/login",
                json={"login_code": "SVT-M-0001", "password": "VadirasDemo#2026"},
            )
            assert login.status_code == 200
            headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

            for path in (
                "/api/v1/auth/contexts",
                "/api/v1/requests",
                "/api/v1/workflows",
                "/api/v1/metrics/overview",
                "/api/v1/agents",
                "/api/v1/departments",
                "/api/v1/tasks",
                "/api/v1/approvals",
            ):
                res = await client_b.get(path, headers=headers)
                assert res.status_code == 200, f"{path} failed on instance B: {res.status_code} {res.text}"
