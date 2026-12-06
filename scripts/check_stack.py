"""Kiểm tra liên kết toàn trình FE (Proxy) -> BE -> DB -> AI -> Workflow Runner."""

from __future__ import annotations

import argparse
import sys
import uuid

import httpx


def _print_row(layer: str, ok: bool, detail: str) -> None:
    tag = "PASS" if ok else "FAIL"
    print(f"[{tag}] {layer:<34} | {detail}")


def verify_stack(*, fe_base: str = "http://localhost:5173", be_base: str = "http://127.0.0.1:8000") -> int:
    c = httpx.Client(trust_env=False, timeout=25.0)
    failures: list[str] = []

    # 1. Direct Backend health
    try:
        r_live = c.get(f"{be_base}/health/live")
        r_ready = c.get(f"{be_base}/health/ready")
        ready_json = r_ready.json()
        db_up = ready_json.get("checks", {}).get("database") == "up"
        temporal_state = ready_json.get("checks", {}).get("temporal")
        ok_be = r_live.status_code == 200 and r_ready.status_code == 200 and db_up
        _print_row(
            "1. Backend + Database",
            ok_be,
            f"live={r_live.status_code}, ready={r_ready.status_code}, db={ready_json.get('checks', {}).get('database')}, temporal={temporal_state}",
        )
        if not ok_be:
            failures.append("Backend/Database chưa sẵn sàng")
    except Exception as exc:
        _print_row("1. Backend + Database", False, f"Lỗi kết nối: {exc}")
        return 1

    # 2. Frontend HTML + Vite Proxy -> Backend
    try:
        r_fe = c.get(f"{fe_base}/")
        r_proxy = c.get(f"{fe_base}/health/ready")
        proxy_db = r_proxy.json().get("checks", {}).get("database") == "up"
        ok_fe = r_fe.status_code == 200 and r_proxy.status_code == 200 and proxy_db
        _print_row(
            "2. Frontend + Proxy (/api, /health)",
            ok_fe,
            f"index={r_fe.status_code}, proxy_ready={r_proxy.status_code}, db_via_proxy={proxy_db}",
        )
        if not ok_fe:
            failures.append("Frontend hoặc Vite proxy tới Backend lỗi")
    except Exception as exc:
        _print_row("2. Frontend + Proxy (/api, /health)", False, f"Lỗi kết nối: {exc}")
        return 1

    # 3. Auth + DB Read via Frontend Proxy (Sao Viet Admin SVT-M-0001)
    try:
        login = c.post(
            f"{fe_base}/api/v1/auth/login",
            json={"login_code": "SVT-M-0001", "password": "VadirasDemo#2026"},
        )
        if login.status_code != 200:
            _print_row("3. FE -> BE -> DB Auth & Query", False, f"login={login.status_code} {login.text[:160]}")
            return 1
        token = login.json()["access_token"]
        hdr = {"Authorization": f"Bearer {token}"}

        reqs_resp = c.get(f"{fe_base}/api/v1/requests?page_size=20", headers=hdr)
        reqs = reqs_resp.json().get("items") or []
        req1 = next((r for r in reqs if r.get("request_number") == "REQ-SV-0001"), reqs[0] if reqs else None)
        ok_reqs = reqs_resp.status_code == 200 and req1 is not None and bool(req1.get("requester_name"))
        _print_row(
            "3. FE -> BE -> DB Auth & Query",
            ok_reqs,
            f"requests={len(reqs)}, sample={req1.get('request_number') if req1 else None} ({req1.get('requester_name') if req1 else 'N/A'})",
        )
        if not ok_reqs or req1 is None:
            failures.append("Không truy vấn được danh sách yêu cầu qua proxy")
            return 1
    except Exception as exc:
        _print_row("3. FE -> BE -> DB Auth & Query", False, f"Lỗi: {exc}")
        return 1

    # 4. Connector readiness + AI Analyze + Live Workflow Execution via Frontend Proxy
    try:
        conn_resp = c.get(f"{fe_base}/api/v1/connectors", headers=hdr)
        conn_items = conn_resp.json() if conn_resp.status_code == 200 else []
        gh_mode = conn_items[0].get("active_mode") if isinstance(conn_items, list) and conn_items else "unknown"
        gh_repos = conn_items[0].get("allowed_repos") if isinstance(conn_items, list) and conn_items else []

        an_resp = c.post(f"{fe_base}/api/v1/requests/{req1['id']}/analyze", headers=hdr)
        an_ok = an_resp.status_code in (200, 202)

        wfs = (c.get(f"{fe_base}/api/v1/workflows", headers=hdr).json().get("items") or [])
        wf_inc = next((w for w in wfs if w.get("request_type") == "INCIDENT"), wfs[0] if wfs else None)
        ver_id = wf_inc.get("published_version_id") if wf_inc else None
        if wf_inc and not ver_id:
            wf_det = c.get(f"{fe_base}/api/v1/workflows/{wf_inc['id']}", headers=hdr).json()
            vers = wf_det.get("versions") or []
            pub = [v for v in vers if v.get("status") == "PUBLISHED"]
            ver_id = (pub[0] if pub else vers[0]).get("id") if vers else None

        run_resp = c.post(
            f"{fe_base}/api/v1/workflow-runs",
            headers={**hdr, "Idempotency-Key": str(uuid.uuid4())},
            json={
                "request_id": req1["id"],
                "workflow_version_id": ver_id,
                "trigger_input": {"source": "check_stack", "note": "Kiem tra tu dong hoa FE-BE-DB"},
            },
        )
        run_data = run_resp.json()
        run_id = run_data.get("id")
        run_detail = c.get(f"{fe_base}/api/v1/workflow-runs/{run_id}", headers=hdr).json() if run_id else {}
        node_runs = run_detail.get("node_runs") or []
        run_status = run_detail.get("status")
        ok_flow = (
            an_ok
            and run_resp.status_code in (200, 201, 202)
            and run_status in {"COMPLETED", "WAITING_APPROVAL", "WAITING_EVENT", "RUNNING"}
            and len(node_runs) > 0
        )
        _print_row(
            "4. AI & Workflow Automation",
            ok_flow,
            f"analyze={an_resp.status_code}, run_status={run_status}, node_runs={len(node_runs)}, github={gh_mode}:{gh_repos}",
        )
        if not ok_flow:
            failures.append(f"Workflow chưa thực thi được các bước (status={run_status}, nodes={len(node_runs)})")
    except Exception as exc:
        _print_row("4. AI & Workflow Automation", False, f"Lỗi: {exc}")
        failures.append(str(exc))

    if failures:
        print("\nKET QUA: THAT BAI ->", "; ".join(failures))
        return 1

    print("\nKET QUA: TOAN BO LIEN KET FE <-> BE <-> DB <-> AI/WORKFLOW HOAT DONG ON DINH.")
    return 0


def main() -> None:
    parser = argparse.ArgumentParser(description="Kiểm tra liên kết toàn trình VADIRAS FLOW")
    parser.add_argument("--fe-url", default="http://localhost:5173")
    parser.add_argument("--be-url", default="http://127.0.0.1:8000")
    args = parser.parse_args()
    sys.exit(verify_stack(fe_base=args.fe_url.rstrip("/"), be_base=args.be_url.rstrip("/")))


if __name__ == "__main__":
    main()
