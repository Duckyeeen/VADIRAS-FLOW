"""Bổ sung mã tổ chức (`org_code`), mã phòng ban 1 ký tự (`short_code`) và mã nhân viên (`employee_code`).

Mã bản nâng cấp: 0010_org_dept_employee_codes
Kế thừa từ: 0009_personal_workspaces
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision: str = "0010_org_dept_employee_codes"
down_revision: str | tuple[str, ...] | None = "0009_personal_workspaces"
branch_labels: str | tuple[str, ...] | None = None
depends_on: str | tuple[str, ...] | None = None


def upgrade() -> None:
    """Thêm 3 cột định danh doanh nghiệp/phòng ban/nhân viên kèm chỉ mục duy nhất."""
    op.add_column("organizations", sa.Column("org_code", sa.String(length=16), nullable=True))
    op.create_index("ix_organizations_org_code", "organizations", ["org_code"], unique=True)

    op.add_column("departments", sa.Column("short_code", sa.String(length=4), nullable=True))
    op.create_index(
        "uq_departments_org_short_code",
        "departments",
        ["organization_id", "short_code"],
        unique=True,
    )

    op.add_column("memberships", sa.Column("employee_code", sa.String(length=32), nullable=True))
    op.create_index(
        "uq_memberships_org_employee_code",
        "memberships",
        ["organization_id", "employee_code"],
        unique=True,
    )


def downgrade() -> None:
    """Gỡ bỏ chỉ mục và 3 cột định danh theo thứ tự ngược lại (tương thích cả SQLite và PostgreSQL)."""
    op.drop_index("uq_memberships_org_employee_code", table_name="memberships")
    with op.batch_alter_table("memberships") as batch_op:
        batch_op.drop_column("employee_code")

    op.drop_index("uq_departments_org_short_code", table_name="departments")
    with op.batch_alter_table("departments") as batch_op:
        batch_op.drop_column("short_code")

    op.drop_index("ix_organizations_org_code", table_name="organizations")
    with op.batch_alter_table("organizations") as batch_op:
        batch_op.drop_column("org_code")
