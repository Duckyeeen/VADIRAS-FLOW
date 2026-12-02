"""Backfill dữ liệu Customer/Internal sang Project và bắt buộc `project_id` cho mọi request tổ chức.

Mã bản nâng cấp: 0011_backfill_and_enforce_request_project
Kế thừa từ: 0010_projects_and_dual_scope
"""

from __future__ import annotations

from datetime import datetime, timezone
import re
from uuid import uuid4

import sqlalchemy as sa
from alembic import op

revision: str = "0011_backfill_and_enforce_request_project"
down_revision: str | tuple[str, ...] | None = "0010_projects_and_dual_scope"
branch_labels: str | tuple[str, ...] | None = None
depends_on: str | tuple[str, ...] | None = None

_OLD_REQUEST_CHECK = (
    "(organization_id IS NOT NULL AND personal_workspace_id IS NULL) "
    "OR (organization_id IS NULL AND personal_workspace_id IS NOT NULL)"
)
_STRICT_REQUEST_CHECK = (
    "(organization_id IS NOT NULL AND project_id IS NOT NULL AND personal_workspace_id IS NULL) "
    "OR (organization_id IS NULL AND project_id IS NULL AND personal_workspace_id IS NOT NULL)"
)


def _slug_code(raw: str) -> str:
    cleaned = re.sub(r"[^A-Z0-9]+", "-", raw.strip().upper()).strip("-")
    return (cleaned or "CUSTOMER")[:40]


def _pick_org_owner_user_id(conn: sa.Connection, org_id: str) -> str | None:
    row = conn.execute(
        sa.text(
            "SELECT user_id FROM memberships "
            "WHERE organization_id = :org_id AND user_kind = 'EMPLOYEE' "
            "ORDER BY created_at ASC LIMIT 1"
        ),
        {"org_id": org_id},
    ).fetchone()
    if row is not None:
        return str(row[0])
    fallback = conn.execute(
        sa.text("SELECT user_id FROM memberships WHERE organization_id = :org_id ORDER BY created_at ASC LIMIT 1"),
        {"org_id": org_id},
    ).fetchone()
    return str(fallback[0]) if fallback is not None else None


def _get_or_create_project(
    conn: sa.Connection,
    *,
    org_id: str,
    code: str,
    name: str,
    customer_account_ref: str,
    project_kind: str,
    created_by_user_id: str,
    now: datetime,
) -> str:
    existing = conn.execute(
        sa.text("SELECT id FROM projects WHERE organization_id = :org_id AND code = :code"),
        {"org_id": org_id, "code": code},
    ).fetchone()
    if existing is not None:
        return str(existing[0])

    pid = str(uuid4())
    conn.execute(
        sa.text(
            "INSERT INTO projects "
            "(id, organization_id, code, name, description, customer_account_ref, project_kind, status, created_by_user_id, closed_at, created_at, updated_at) "
            "VALUES (:id, :org_id, :code, :name, :desc, :cref, :pkind, 'ACTIVE', :uid, NULL, :now, :now)"
        ),
        {
            "id": pid,
            "org_id": org_id,
            "code": code,
            "name": name,
            "desc": "Dự án được tạo tự động khi chuyển đổi dữ liệu hiện hữu.",
            "cref": customer_account_ref,
            "pkind": project_kind,
            "uid": created_by_user_id,
            "now": now,
        },
    )
    return pid


def _backfill_existing_requests(conn: sa.Connection) -> None:
    now = datetime.now(timezone.utc)

    # 1. Đồng bộ requester_user_id cho các request cũ tạo qua membership
    conn.execute(
        sa.text(
            "UPDATE requests "
            "SET requester_user_id = ("
            "  SELECT m.user_id FROM memberships m WHERE m.id = requests.requester_membership_id"
            ") "
            "WHERE requester_user_id IS NULL AND requester_membership_id IS NOT NULL"
        )
    )

    # 2. Gán project mặc định cho từng cặp (organization_id, customer_account_ref) có request chưa gắn project
    req_rows = conn.execute(
        sa.text(
            "SELECT DISTINCT organization_id, customer_account_ref "
            "FROM requests "
            "WHERE organization_id IS NOT NULL AND project_id IS NULL"
        )
    ).fetchall()

    for org_id, cust_ref in req_rows:
        owner_uid = _pick_org_owner_user_id(conn, str(org_id))
        if owner_uid is None:
            continue

        cleaned_ref = (str(cust_ref).strip() if cust_ref is not None else "")
        if cleaned_ref:
            code = f"LEGACY-{_slug_code(cleaned_ref)}"[:64]
            pid = _get_or_create_project(
                conn,
                org_id=str(org_id),
                code=code,
                name=f"Dự án mặc định ({cleaned_ref})",
                customer_account_ref=cleaned_ref,
                project_kind="CUSTOMER_PROJECT",
                created_by_user_id=owner_uid,
                now=now,
            )
            conn.execute(
                sa.text(
                    "UPDATE requests SET project_id = :pid "
                    "WHERE organization_id = :org_id AND project_id IS NULL AND customer_account_ref = :cref"
                ),
                {"pid": pid, "org_id": str(org_id), "cref": cleaned_ref},
            )
        else:
            q_pid = _get_or_create_project(
                conn,
                org_id=str(org_id),
                code="__INTERNAL_QUARANTINE__",
                name="Dự án cách ly nội bộ",
                customer_account_ref="__INTERNAL_QUARANTINE__",
                project_kind="INTERNAL_QUARANTINE",
                created_by_user_id=owner_uid,
                now=now,
            )
            conn.execute(
                sa.text(
                    "UPDATE requests SET project_id = :pid "
                    "WHERE organization_id = :org_id AND project_id IS NULL "
                    "AND (customer_account_ref IS NULL OR TRIM(customer_account_ref) = '')"
                ),
                {"pid": q_pid, "org_id": str(org_id)},
            )

    # 3. Tạo ProjectMember tương ứng cho các CUSTOMER_CONTACT cũ có customer_account_ref hợp lệ
    cust_members = conn.execute(
        sa.text(
            "SELECT m.organization_id, m.user_id, m.customer_account_ref "
            "FROM memberships m "
            "WHERE m.user_kind = 'CUSTOMER_CONTACT' AND m.status = 'ACTIVE' "
            "AND m.customer_account_ref IS NOT NULL AND TRIM(m.customer_account_ref) != ''"
        )
    ).fetchall()
    for org_id, user_id, cust_ref in cust_members:
        owner_uid = _pick_org_owner_user_id(conn, str(org_id)) or str(user_id)
        cleaned_ref = str(cust_ref).strip()
        code = f"LEGACY-{_slug_code(cleaned_ref)}"[:64]
        pid = _get_or_create_project(
            conn,
            org_id=str(org_id),
            code=code,
            name=f"Dự án mặc định ({cleaned_ref})",
            customer_account_ref=cleaned_ref,
            project_kind="CUSTOMER_PROJECT",
            created_by_user_id=owner_uid,
            now=now,
        )
        exists = conn.execute(
            sa.text("SELECT id FROM project_members WHERE project_id = :pid AND user_id = :uid"),
            {"pid": pid, "uid": str(user_id)},
        ).fetchone()
        if exists is None:
            conn.execute(
                sa.text(
                    "INSERT INTO project_members "
                    "(id, organization_id, project_id, user_id, role, status, joined_at, removed_at, invited_by_user_id, created_at, updated_at) "
                    "VALUES (:id, :org_id, :pid, :uid, 'CUSTOMER_MEMBER', 'ACTIVE', :now, NULL, :inviter, :now, :now)"
                ),
                {
                    "id": str(uuid4()),
                    "org_id": str(org_id),
                    "pid": pid,
                    "uid": str(user_id),
                    "inviter": owner_uid,
                    "now": now,
                },
            )


def upgrade() -> None:
    """Chạy backfill dữ liệu cũ sang project và siết ràng buộc `project_id` bắt buộc cho request tổ chức."""
    conn = op.get_bind()
    _backfill_existing_requests(conn)

    remaining = conn.execute(
        sa.text("SELECT COUNT(*) FROM requests WHERE organization_id IS NOT NULL AND project_id IS NULL")
    ).scalar_one()
    if int(remaining) > 0:
        raise RuntimeError(f"Còn {remaining} request thuộc tổ chức chưa được gán project_id trước khi siết NOT NULL.")

    with op.batch_alter_table("requests") as batch_op:
        batch_op.drop_constraint("ck_requests_owner_scope_xor", type_="check")
        batch_op.create_check_constraint("ck_requests_owner_scope_xor", _STRICT_REQUEST_CHECK)


def downgrade() -> None:
    """Nới lại ràng buộc `project_id` nullable cho request tổ chức khi rollback."""
    with op.batch_alter_table("requests") as batch_op:
        batch_op.drop_constraint("ck_requests_owner_scope_xor", type_="check")
        batch_op.create_check_constraint("ck_requests_owner_scope_xor", _OLD_REQUEST_CHECK)
