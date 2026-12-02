"""Tạo bảng Project/Member/Invitation và mở rộng Dual-Scope XOR cho các bảng nghiệp vụ dùng chung.

Mã bản nâng cấp: 0010_projects_and_dual_scope
Kế thừa từ: 0009_personal_and_email_verification
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision: str = "0010_projects_and_dual_scope"
down_revision: str | tuple[str, ...] | None = "0009_personal_and_email_verification"
branch_labels: str | tuple[str, ...] | None = None
depends_on: str | tuple[str, ...] | None = None

_DUAL_SCOPE_XOR_SQL = (
    "(organization_id IS NOT NULL AND personal_workspace_id IS NULL) "
    "OR (organization_id IS NULL AND personal_workspace_id IS NOT NULL)"
)

_SIMPLE_DUAL_SCOPE_TABLES = (
    "human_tasks",
    "request_analyses",
    "agent_tasks",
    "agent_runs",
    "llm_call_records",
    "workflow_versions",
    "workflow_node_runs",
    "workflow_replan_proposals",
    "policy_decisions",
    "approval_requests",
    "verification_runs",
    "execution_evidence",
    "memory_items",
    "outbox_events",
)


def _upgrade_dual_scope_table(table_name: str) -> None:
    with op.batch_alter_table(table_name) as batch_op:
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.add_column(sa.Column("personal_workspace_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            f"fk_{table_name}_personal_workspace_id_personal_workspaces",
            "personal_workspaces",
            ["personal_workspace_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_index(f"ix_{table_name}_personal_workspace_id", ["personal_workspace_id"])
        batch_op.create_check_constraint(f"ck_{table_name}_owner_scope_xor", _DUAL_SCOPE_XOR_SQL)


def _downgrade_dual_scope_table(table_name: str) -> None:
    with op.batch_alter_table(table_name) as batch_op:
        batch_op.drop_constraint(f"ck_{table_name}_owner_scope_xor", type_="check")
        batch_op.drop_index(f"ix_{table_name}_personal_workspace_id")
        batch_op.drop_constraint(
            f"fk_{table_name}_personal_workspace_id_personal_workspaces",
            type_="foreignkey",
        )
        batch_op.drop_column("personal_workspace_id")
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=False)


def upgrade() -> None:
    """Tạo 3 bảng `projects`, `project_members`, `project_invitations` và mở rộng Dual-Scope."""
    # 1. Bảng dự án khách hàng
    op.create_table(
        "projects",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("organization_id", sa.String(length=36), nullable=False),
        sa.Column("code", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("customer_account_ref", sa.String(length=128), nullable=False),
        sa.Column("project_kind", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("created_by_user_id", sa.String(length=36), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], name="fk_projects_created_by_user_id_users", ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name="fk_projects_organization_id_organizations", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_projects"),
        sa.UniqueConstraint("organization_id", "code", name="uq_projects_org_code"),
    )
    op.create_index("ix_projects_organization_id", "projects", ["organization_id"])
    op.create_index("ix_projects_customer_account_ref", "projects", ["customer_account_ref"])
    op.create_index("ix_projects_project_kind", "projects", ["project_kind"])
    op.create_index("ix_projects_status", "projects", ["status"])

    # 2. Bảng thành viên dự án
    op.create_table(
        "project_members",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("organization_id", sa.String(length=36), nullable=False),
        sa.Column("project_id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("role", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("joined_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("removed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("invited_by_user_id", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["invited_by_user_id"], ["users.id"], name="fk_project_members_invited_by_user_id_users", ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name="fk_project_members_organization_id_organizations", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], name="fk_project_members_project_id_projects", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_project_members_user_id_users", ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_project_members"),
        sa.UniqueConstraint("project_id", "user_id", name="uq_project_members_project_user"),
    )
    op.create_index("ix_project_members_organization_id", "project_members", ["organization_id"])
    op.create_index("ix_project_members_project_id", "project_members", ["project_id"])
    op.create_index("ix_project_members_user_id", "project_members", ["user_id"])
    op.create_index("ix_project_members_status", "project_members", ["status"])

    # 3. Bảng lời mời tham gia dự án (unique partial index pending theo project + email)
    op.create_table(
        "project_invitations",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("organization_id", sa.String(length=36), nullable=False),
        sa.Column("project_id", sa.String(length=36), nullable=False),
        sa.Column("invited_email", sa.String(length=254), nullable=False),
        sa.Column("role", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("invited_by_user_id", sa.String(length=36), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("seen_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("responded_by_user_id", sa.String(length=36), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_by_user_id", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["invited_by_user_id"], ["users.id"], name="fk_project_invitations_invited_by_user_id_users", ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name="fk_project_invitations_organization_id_organizations", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], name="fk_project_invitations_project_id_projects", ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["responded_by_user_id"], ["users.id"], name="fk_project_invitations_responded_by_user_id_users", ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["revoked_by_user_id"], ["users.id"], name="fk_project_invitations_revoked_by_user_id_users", ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name="pk_project_invitations"),
    )
    op.create_index("ix_project_invitations_organization_id", "project_invitations", ["organization_id"])
    op.create_index("ix_project_invitations_project_id", "project_invitations", ["project_id"])
    op.create_index("ix_project_invitations_invited_email", "project_invitations", ["invited_email"])
    op.create_index("ix_project_invitations_status", "project_invitations", ["status"])
    op.create_index(
        "uq_project_invitations_pending_email",
        "project_invitations",
        ["project_id", "invited_email"],
        unique=True,
        sqlite_where=sa.text("status = 'pending'"),
        postgresql_where=sa.text("status = 'pending'"),
    )

    # 4. Mở rộng `requests` (project_id nullable ở pha 2, dual-scope, requester_user_id & requester_project_member_id)
    with op.batch_alter_table("requests") as batch_op:
        batch_op.drop_constraint("uq_requests_org_number", type_="unique")
        batch_op.drop_constraint("uq_requests_org_idempotency", type_="unique")
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.alter_column("requester_membership_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.add_column(sa.Column("personal_workspace_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("project_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("requester_user_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("requester_project_member_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            "fk_requests_personal_workspace_id_personal_workspaces",
            "personal_workspaces",
            ["personal_workspace_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_foreign_key(
            "fk_requests_project_id_projects",
            "projects",
            ["project_id"],
            ["id"],
            ondelete="RESTRICT",
        )
        batch_op.create_foreign_key(
            "fk_requests_requester_user_id_users",
            "users",
            ["requester_user_id"],
            ["id"],
            ondelete="RESTRICT",
        )
        batch_op.create_foreign_key(
            "fk_requests_requester_project_member_id_project_members",
            "project_members",
            ["requester_project_member_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index("ix_requests_personal_workspace_id", ["personal_workspace_id"])
        batch_op.create_index("ix_requests_project_id", ["project_id"])
        batch_op.create_index("ix_requests_requester_user_id", ["requester_user_id"])
        batch_op.create_index("ix_requests_requester_project_member_id", ["requester_project_member_id"])
        batch_op.create_check_constraint("ck_requests_owner_scope_xor", _DUAL_SCOPE_XOR_SQL)

    op.create_index(
        "uq_requests_org_number",
        "requests",
        ["organization_id", "request_number"],
        unique=True,
        sqlite_where=sa.text("organization_id IS NOT NULL"),
        postgresql_where=sa.text("organization_id IS NOT NULL"),
    )
    op.create_index(
        "uq_requests_org_idempotency",
        "requests",
        ["organization_id", "idempotency_key"],
        unique=True,
        sqlite_where=sa.text("organization_id IS NOT NULL AND idempotency_key IS NOT NULL"),
        postgresql_where=sa.text("organization_id IS NOT NULL AND idempotency_key IS NOT NULL"),
    )
    op.create_index(
        "uq_requests_personal_number",
        "requests",
        ["personal_workspace_id", "request_number"],
        unique=True,
        sqlite_where=sa.text("personal_workspace_id IS NOT NULL"),
        postgresql_where=sa.text("personal_workspace_id IS NOT NULL"),
    )
    op.create_index(
        "uq_requests_personal_idempotency",
        "requests",
        ["personal_workspace_id", "idempotency_key"],
        unique=True,
        sqlite_where=sa.text("personal_workspace_id IS NOT NULL AND idempotency_key IS NOT NULL"),
        postgresql_where=sa.text("personal_workspace_id IS NOT NULL AND idempotency_key IS NOT NULL"),
    )

    # 5. Mở rộng `request_participants`, `request_attachments`, `request_messages`
    with op.batch_alter_table("request_participants") as batch_op:
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.alter_column("membership_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.add_column(sa.Column("personal_workspace_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("user_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("project_member_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            "fk_request_participants_personal_workspace_id_personal_workspaces",
            "personal_workspaces",
            ["personal_workspace_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_foreign_key(
            "fk_request_participants_user_id_users",
            "users",
            ["user_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_foreign_key(
            "fk_request_participants_project_member_id_project_members",
            "project_members",
            ["project_member_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index("ix_request_participants_personal_workspace_id", ["personal_workspace_id"])
        batch_op.create_index("ix_request_participants_user_id", ["user_id"])
        batch_op.create_index("ix_request_participants_project_member_id", ["project_member_id"])
        batch_op.create_check_constraint("ck_request_participants_owner_scope_xor", _DUAL_SCOPE_XOR_SQL)

    with op.batch_alter_table("request_attachments") as batch_op:
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.alter_column("uploaded_by_membership_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.add_column(sa.Column("personal_workspace_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("uploaded_by_user_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("uploaded_by_project_member_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            "fk_request_attachments_personal_workspace_id_personal_workspaces",
            "personal_workspaces",
            ["personal_workspace_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_foreign_key(
            "fk_request_attachments_uploaded_by_user_id_users",
            "users",
            ["uploaded_by_user_id"],
            ["id"],
            ondelete="RESTRICT",
        )
        batch_op.create_foreign_key(
            "fk_request_attachments_uploaded_by_project_member_id_pm",
            "project_members",
            ["uploaded_by_project_member_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index("ix_request_attachments_personal_workspace_id", ["personal_workspace_id"])
        batch_op.create_check_constraint("ck_request_attachments_owner_scope_xor", _DUAL_SCOPE_XOR_SQL)

    with op.batch_alter_table("request_messages") as batch_op:
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.alter_column("author_membership_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.add_column(sa.Column("personal_workspace_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("author_user_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("author_project_member_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            "fk_request_messages_personal_workspace_id_personal_workspaces",
            "personal_workspaces",
            ["personal_workspace_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_foreign_key(
            "fk_request_messages_author_user_id_users",
            "users",
            ["author_user_id"],
            ["id"],
            ondelete="RESTRICT",
        )
        batch_op.create_foreign_key(
            "fk_request_messages_author_project_member_id_project_members",
            "project_members",
            ["author_project_member_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index("ix_request_messages_personal_workspace_id", ["personal_workspace_id"])
        batch_op.create_index("ix_request_messages_author_user_id", ["author_user_id"])
        batch_op.create_index("ix_request_messages_author_project_member_id", ["author_project_member_id"])
        batch_op.create_check_constraint("ck_request_messages_owner_scope_xor", _DUAL_SCOPE_XOR_SQL)

    # 6. Mở rộng `workflow_definitions` & `workflow_runs` với partial unique index
    with op.batch_alter_table("workflow_definitions") as batch_op:
        batch_op.drop_constraint("uq_workflow_definitions_org_code", type_="unique")
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.add_column(sa.Column("personal_workspace_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            "fk_workflow_definitions_personal_workspace_id_personal_workspaces",
            "personal_workspaces",
            ["personal_workspace_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_index("ix_workflow_definitions_personal_workspace_id", ["personal_workspace_id"])
        batch_op.create_check_constraint("ck_workflow_definitions_owner_scope_xor", _DUAL_SCOPE_XOR_SQL)

    op.create_index(
        "uq_workflow_definitions_org_code",
        "workflow_definitions",
        ["organization_id", "code"],
        unique=True,
        sqlite_where=sa.text("organization_id IS NOT NULL"),
        postgresql_where=sa.text("organization_id IS NOT NULL"),
    )
    op.create_index(
        "uq_workflow_definitions_personal_code",
        "workflow_definitions",
        ["personal_workspace_id", "code"],
        unique=True,
        sqlite_where=sa.text("personal_workspace_id IS NOT NULL"),
        postgresql_where=sa.text("personal_workspace_id IS NOT NULL"),
    )

    with op.batch_alter_table("workflow_runs") as batch_op:
        batch_op.drop_constraint("uq_workflow_runs_org_idempotency", type_="unique")
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.add_column(sa.Column("personal_workspace_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            "fk_workflow_runs_personal_workspace_id_personal_workspaces",
            "personal_workspaces",
            ["personal_workspace_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_index("ix_workflow_runs_personal_workspace_id", ["personal_workspace_id"])
        batch_op.create_check_constraint("ck_workflow_runs_owner_scope_xor", _DUAL_SCOPE_XOR_SQL)

    op.create_index(
        "uq_workflow_runs_org_idempotency",
        "workflow_runs",
        ["organization_id", "idempotency_key"],
        unique=True,
        sqlite_where=sa.text("organization_id IS NOT NULL AND idempotency_key IS NOT NULL"),
        postgresql_where=sa.text("organization_id IS NOT NULL AND idempotency_key IS NOT NULL"),
    )
    op.create_index(
        "uq_workflow_runs_personal_idempotency",
        "workflow_runs",
        ["personal_workspace_id", "idempotency_key"],
        unique=True,
        sqlite_where=sa.text("personal_workspace_id IS NOT NULL AND idempotency_key IS NOT NULL"),
        postgresql_where=sa.text("personal_workspace_id IS NOT NULL AND idempotency_key IS NOT NULL"),
    )

    # 7. Mở rộng `approval_decisions` & `permission_grants`
    with op.batch_alter_table("approval_decisions") as batch_op:
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.alter_column("approver_membership_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.add_column(sa.Column("personal_workspace_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("approver_user_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            "fk_approval_decisions_personal_workspace_id_personal_workspaces",
            "personal_workspaces",
            ["personal_workspace_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_foreign_key(
            "fk_approval_decisions_approver_user_id_users",
            "users",
            ["approver_user_id"],
            ["id"],
            ondelete="RESTRICT",
        )
        batch_op.create_index("ix_approval_decisions_personal_workspace_id", ["personal_workspace_id"])
        batch_op.create_check_constraint("ck_approval_decisions_owner_scope_xor", _DUAL_SCOPE_XOR_SQL)

    with op.batch_alter_table("permission_grants") as batch_op:
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.alter_column("agent_identity_id", existing_type=sa.String(length=36), nullable=True)
        batch_op.add_column(sa.Column("personal_workspace_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            "fk_permission_grants_personal_workspace_id_personal_workspaces",
            "personal_workspaces",
            ["personal_workspace_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_index("ix_permission_grants_personal_workspace_id", ["personal_workspace_id"])
        batch_op.create_check_constraint("ck_permission_grants_owner_scope_xor", _DUAL_SCOPE_XOR_SQL)

    # 8. Các bảng Dual-Scope tiêu chuẩn còn lại
    for tbl in _SIMPLE_DUAL_SCOPE_TABLES:
        _upgrade_dual_scope_table(tbl)


def downgrade() -> None:
    """Hoàn nguyên toàn bộ thay đổi của bản nâng cấp 0010 theo thứ tự ngược lại."""
    for tbl in reversed(_SIMPLE_DUAL_SCOPE_TABLES):
        _downgrade_dual_scope_table(tbl)

    with op.batch_alter_table("permission_grants") as batch_op:
        batch_op.drop_constraint("ck_permission_grants_owner_scope_xor", type_="check")
        batch_op.drop_index("ix_permission_grants_personal_workspace_id")
        batch_op.drop_constraint("fk_permission_grants_personal_workspace_id_personal_workspaces", type_="foreignkey")
        batch_op.drop_column("personal_workspace_id")
        batch_op.alter_column("agent_identity_id", existing_type=sa.String(length=36), nullable=False)
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=False)

    with op.batch_alter_table("approval_decisions") as batch_op:
        batch_op.drop_constraint("ck_approval_decisions_owner_scope_xor", type_="check")
        batch_op.drop_index("ix_approval_decisions_personal_workspace_id")
        batch_op.drop_constraint("fk_approval_decisions_approver_user_id_users", type_="foreignkey")
        batch_op.drop_constraint("fk_approval_decisions_personal_workspace_id_personal_workspaces", type_="foreignkey")
        batch_op.drop_column("approver_user_id")
        batch_op.drop_column("personal_workspace_id")
        batch_op.alter_column("approver_membership_id", existing_type=sa.String(length=36), nullable=False)
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=False)

    op.drop_index("uq_workflow_runs_personal_idempotency", table_name="workflow_runs")
    op.drop_index("uq_workflow_runs_org_idempotency", table_name="workflow_runs")
    with op.batch_alter_table("workflow_runs") as batch_op:
        batch_op.drop_constraint("ck_workflow_runs_owner_scope_xor", type_="check")
        batch_op.drop_index("ix_workflow_runs_personal_workspace_id")
        batch_op.drop_constraint("fk_workflow_runs_personal_workspace_id_personal_workspaces", type_="foreignkey")
        batch_op.drop_column("personal_workspace_id")
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=False)
        batch_op.create_unique_constraint("uq_workflow_runs_org_idempotency", ["organization_id", "idempotency_key"])

    op.drop_index("uq_workflow_definitions_personal_code", table_name="workflow_definitions")
    op.drop_index("uq_workflow_definitions_org_code", table_name="workflow_definitions")
    with op.batch_alter_table("workflow_definitions") as batch_op:
        batch_op.drop_constraint("ck_workflow_definitions_owner_scope_xor", type_="check")
        batch_op.drop_index("ix_workflow_definitions_personal_workspace_id")
        batch_op.drop_constraint("fk_workflow_definitions_personal_workspace_id_personal_workspaces", type_="foreignkey")
        batch_op.drop_column("personal_workspace_id")
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=False)
        batch_op.create_unique_constraint("uq_workflow_definitions_org_code", ["organization_id", "code"])

    with op.batch_alter_table("request_messages") as batch_op:
        batch_op.drop_constraint("ck_request_messages_owner_scope_xor", type_="check")
        batch_op.drop_index("ix_request_messages_author_project_member_id")
        batch_op.drop_index("ix_request_messages_author_user_id")
        batch_op.drop_index("ix_request_messages_personal_workspace_id")
        batch_op.drop_constraint("fk_request_messages_author_project_member_id_project_members", type_="foreignkey")
        batch_op.drop_constraint("fk_request_messages_author_user_id_users", type_="foreignkey")
        batch_op.drop_constraint("fk_request_messages_personal_workspace_id_personal_workspaces", type_="foreignkey")
        batch_op.drop_column("author_project_member_id")
        batch_op.drop_column("author_user_id")
        batch_op.drop_column("personal_workspace_id")
        batch_op.alter_column("author_membership_id", existing_type=sa.String(length=36), nullable=False)
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=False)

    with op.batch_alter_table("request_attachments") as batch_op:
        batch_op.drop_constraint("ck_request_attachments_owner_scope_xor", type_="check")
        batch_op.drop_index("ix_request_attachments_personal_workspace_id")
        batch_op.drop_constraint("fk_request_attachments_uploaded_by_project_member_id_pm", type_="foreignkey")
        batch_op.drop_constraint("fk_request_attachments_uploaded_by_user_id_users", type_="foreignkey")
        batch_op.drop_constraint("fk_request_attachments_personal_workspace_id_personal_workspaces", type_="foreignkey")
        batch_op.drop_column("uploaded_by_project_member_id")
        batch_op.drop_column("uploaded_by_user_id")
        batch_op.drop_column("personal_workspace_id")
        batch_op.alter_column("uploaded_by_membership_id", existing_type=sa.String(length=36), nullable=False)
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=False)

    with op.batch_alter_table("request_participants") as batch_op:
        batch_op.drop_constraint("ck_request_participants_owner_scope_xor", type_="check")
        batch_op.drop_index("ix_request_participants_project_member_id")
        batch_op.drop_index("ix_request_participants_user_id")
        batch_op.drop_index("ix_request_participants_personal_workspace_id")
        batch_op.drop_constraint("fk_request_participants_project_member_id_project_members", type_="foreignkey")
        batch_op.drop_constraint("fk_request_participants_user_id_users", type_="foreignkey")
        batch_op.drop_constraint("fk_request_participants_personal_workspace_id_personal_workspaces", type_="foreignkey")
        batch_op.drop_column("project_member_id")
        batch_op.drop_column("user_id")
        batch_op.drop_column("personal_workspace_id")
        batch_op.alter_column("membership_id", existing_type=sa.String(length=36), nullable=False)
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=False)

    op.drop_index("uq_requests_personal_idempotency", table_name="requests")
    op.drop_index("uq_requests_personal_number", table_name="requests")
    op.drop_index("uq_requests_org_idempotency", table_name="requests")
    op.drop_index("uq_requests_org_number", table_name="requests")
    with op.batch_alter_table("requests") as batch_op:
        batch_op.drop_constraint("ck_requests_owner_scope_xor", type_="check")
        batch_op.drop_index("ix_requests_requester_project_member_id")
        batch_op.drop_index("ix_requests_requester_user_id")
        batch_op.drop_index("ix_requests_project_id")
        batch_op.drop_index("ix_requests_personal_workspace_id")
        batch_op.drop_constraint("fk_requests_requester_project_member_id_project_members", type_="foreignkey")
        batch_op.drop_constraint("fk_requests_requester_user_id_users", type_="foreignkey")
        batch_op.drop_constraint("fk_requests_project_id_projects", type_="foreignkey")
        batch_op.drop_constraint("fk_requests_personal_workspace_id_personal_workspaces", type_="foreignkey")
        batch_op.drop_column("requester_project_member_id")
        batch_op.drop_column("requester_user_id")
        batch_op.drop_column("project_id")
        batch_op.drop_column("personal_workspace_id")
        batch_op.alter_column("requester_membership_id", existing_type=sa.String(length=36), nullable=False)
        batch_op.alter_column("organization_id", existing_type=sa.String(length=36), nullable=False)
        batch_op.create_unique_constraint("uq_requests_org_idempotency", ["organization_id", "idempotency_key"])
        batch_op.create_unique_constraint("uq_requests_org_number", ["organization_id", "request_number"])

    op.drop_index("uq_project_invitations_pending_email", table_name="project_invitations")
    op.drop_table("project_invitations")
    op.drop_table("project_members")
    op.drop_table("projects")
