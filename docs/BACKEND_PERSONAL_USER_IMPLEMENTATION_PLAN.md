# KẾ HOẠCH TRIỂN KHAI LUỒNG PERSONAL CHO NGƯỜI DÙNG CÁ NHÂN
*(Đối chiếu [BACKEND_PERSONAL_USER_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_PERSONAL_USER_SCENARIO.md) với mã nguồn nhánh `feat/backend-platform-v1` và `origin/dev`)*

> **Phiên bản tài liệu:** 1.0 (Kết quả kiểm toán Giai đoạn 0 & Kế hoạch triển khai chi tiết trước khi sửa mã nguồn)  
> **Cơ sở tham chiếu:** [BACKEND_PERSONAL_USER_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_PERSONAL_USER_SCENARIO.md), [PLATFORM_USE_CASE_ANALYSIS.md](file:///c:/GitHub/VADIRAS-FLOW/docs/PLATFORM_USE_CASE_ANALYSIS.md), [BACKEND_BUSINESS_CUSTOMER_IMPLEMENTATION_PLAN.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_BUSINESS_CUSTOMER_IMPLEMENTATION_PLAN.md)  
> **Trạng thái kiểm thử nền trước khi triển khai:** `py -3.11 -m pytest -q` đạt **82/82 test pass** trên nhánh `feat/backend-platform-v1`.

---

## 1. Kết quả Kiểm toán Hiện trạng Backend (Giai đoạn 0 — Audit Report)

### 1.1 Tổng quan mức độ hoàn thành trên các nhánh

| Nhánh | Trạng thái triển khai `BACKEND_PERSONAL_USER_SCENARIO.md` | Chi tiết thực tế trong kho mã nguồn |
|---|---|---|
| **`feat/backend-platform-v1`** *(nhánh đích hiện tại)* | **0/6 giai đoạn** | Chưa có phân hệ `app/modules/personal/`, chưa có bảng `personal_workspaces`, chưa có xác minh email hay quyền riêng tư cá nhân. |
| **`origin/dev`** *(nhánh phát triển song song)* | **~30% Giai đoạn 1** | Đã có migration `0009_personal_workspaces` và `app/modules/personal/` (`PersonalWorkspace`, `PersonalRefreshTokenSession`, JWT `create_personal_token`/`decode_personal_token` với `scope="personal"` và `pwid`, 5 tuyến `/api/v1/auth/personal/register|login|refresh|logout` và `/api/v1/personal/me`). |

### 1.2 Năm khoảng trống ngay trong Giai đoạn 1 trên `origin/dev`

1. **Chưa có xác minh email:** `users` chưa có `email_verified_at` và chưa có bảng token xác minh, nên `register_personal` trên `origin/dev` hiện phải khóa đăng ký ở `APP_ENV=prod/production` (`503 PERSONAL_SIGNUP_UNAVAILABLE`).
2. **Lộ thông tin email đã đăng ký:** `register_personal` trên `origin/dev` đang trả `409 EMAIL_ALREADY_REGISTERED`, vi phạm yêu cầu Bước 1 trong kịch bản (*"không tiết lộ email đã tồn tại qua thông báo phân biệt"*).
3. **Chưa có quên/đổi mật khẩu & thu hồi toàn bộ phiên:** Chưa có token reset mật khẩu dùng 1 lần và API logout-all.
4. **Chưa có API liệt kê & chuyển đổi ngữ cảnh:** Chưa có `/auth/contexts` và `/auth/contexts/switch` cho tài khoản vừa có Personal vừa có Business hoặc Customer Project.
5. **0% Giai đoạn 2–6:** Toàn bộ Request/Task, Workflow/Runtime/SSE, AI/Governance, History và Account Privacy Export/Delete chưa hỗ trợ phạm vi Personal.

### 1.3 Bản đồ kiểm toán các ràng buộc `organization_id` & `membership_id` trên toàn bộ 10 phân hệ

| Phân hệ / Tệp đã kiểm toán | Ràng buộc hiện tại (`organization_id` / `membership_id` / `require_employee`) | Tác động khi hỗ trợ Personal |
|---|---|---|
| **DB Mixins** ([app/db/mixins.py](file:///c:/GitHub/VADIRAS-FLOW/app/db/mixins.py#L43-L51)) | `OrgScopedMixin` ép `organization_id: Mapped[str]` `nullable=False`, `FK -> organizations.id`. | Cần tách mixin `DualScopeMixin` (hoặc `OptionalOrgAndPersonalMixin`) kèm ràng buộc `CHECK` XOR ở cấp CSDL. |
| **Identity** ([identity/models.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/identity/models.py), [service.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/identity/service.py)) | `AuthenticatedActor` bắt buộc `membership_id`, `organization_id`; `login_user` chặn user không có `Membership`. | Giữ nguyên cho Business nội bộ; tách `PersonalActor` + `get_current_personal_actor` và bổ sung API `/auth/contexts`. |
| **Requests** ([requests/models.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/requests/models.py), [service.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/requests/service.py)) | `requests.requester_membership_id`, `request_participants.membership_id`, `request_attachments.uploaded_by_membership_id`, `request_messages.author_membership_id` đều `NOT NULL`; `requests` có unique `(organization_id, request_number)` và `(organization_id, idempotency_key)`. | Chuyển `organization_id` & `*_membership_id` sang `nullable=True`, thêm `personal_workspace_id` + `*_user_id`, thêm partial unique index theo `personal_workspace_id`, cập nhật sinh mã `REQ-xxxxxx` theo workspace. |
| **Workflows** ([workflows/models.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/workflows/models.py), [service.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/workflows/service.py)) | `workflow_definitions` (`uq_workflow_definitions_org_code`), `workflow_versions`, `workflow_runs` (`uq_workflow_runs_org_idempotency`), `workflow_node_runs`, `workflow_replan_proposals` đều dùng `OrgScopedMixin`; mọi service gọi `require_employee`. | Bổ sung `personal_workspace_id` + XOR `CHECK` + partial unique cho Personal; thêm luồng service nhận `PersonalActor` và lọc node type an toàn. |
| **Runtime** ([runtime/contracts.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/runtime/contracts.py#L10-L79), [activities.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/runtime/activities.py)) | `WorkflowRunInput` & `NodeExecutionInput` bắt buộc `organization_id: str` và `started_by_membership_id: str`; `service.py` gọi `require_employee`. | Thêm trường `scope_type` (`ENTERPRISE` \| `PERSONAL`), `personal_workspace_id: str \| None`, biến `organization_id` & `started_by_membership_id` thành `str \| None` đóng băng bất biến lúc khởi chạy. |
| **AI Intelligence** ([ai_intelligence/models.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/ai_intelligence/models.py), `service.py`) | `prompt_versions`, `agent_tasks`, `agent_runs`, `llm_call_records` đều `OrgScopedMixin`; tất cả service gọi `require_employee`. | Hỗ trợ `personal_workspace_id` cho `agent_tasks`/`agent_runs`/`llm_call_records`; dùng `PromptRegistry` hệ thống mặc định hoặc prompt cá nhân không đọc dữ liệu tổ chức. |
| **Governance** ([governance/models.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/governance/models.py)) | `policy_sets`, `policy_rules`, `policy_decisions`, `approval_requests`, `approval_decisions` (`approver_membership_id NOT NULL`), `permission_grants` đều `OrgScopedMixin`. | Thêm `personal_workspace_id` cho `policy_decisions`, `approval_requests`, `approval_decisions` (`approver_membership_id` nullable + `approver_user_id`), `permission_grants`; áp dụng bộ policy mặc định an toàn cho Personal. |
| **Verification & Audit** ([verification/models.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/verification/models.py)) | `verification_runs`, `execution_evidence`, `audit_logs` đều `OrgScopedMixin`; `/audit-logs` chỉ cho `EMPLOYEE`. | Personal chỉ xem xác minh/lịch sử của chính `personal_workspace_id`; **tuyệt đối không** trả `audit_logs` nội bộ doanh nghiệp. |
| **Memory** ([memory/models.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/memory/models.py#L47-L101)) | `memory_items` dùng `OrgScopedMixin`. | Thêm `personal_workspace_id` + XOR `CHECK`; mọi truy vấn `pgvector` của Personal bắt buộc lọc `personal_workspace_id == actor.workspace_id` và `organization_id IS NULL`. |
| **Observability** ([observability/models.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/observability/models.py), [router.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/observability/router.py)) | `outbox_events` & `sla_policies` dùng `OrgScopedMixin`; SSE `/workflow-runs/{run_id}/events` và `/metrics/*` gọi `require_employee`. | Mở rộng `outbox_events` có `personal_workspace_id` + XOR `CHECK`; tạo tuyến SSE riêng cho Personal lọc theo `personal_workspace_id` và `scope_type = PERSONAL`. |
| **Connectors** ([connectors/models.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/connectors/models.py)) | `connector_installations`, `connector_resource_scopes`, `connector_operation_records` gắn chặt `organization_id`. | Personal **không được phép** truy cập `ConnectorInstallation` của bất kỳ tổ chức nào; `ToolBroker` chặn mọi thao tác connector tổ chức trong ngữ cảnh Personal. |

> **Ghi chú phạm vi File / Attachment / Signed URL:** Bảng `request_attachments` đã có từ migration `0002`, nhưng hiện chưa có endpoint upload/download/signed URL hay object storage adapter trong repo. Giai đoạn triển khai sẽ cập nhật schema an toàn cho `request_attachments` và viết sẵn helper `assert_attachment_personal_scope`, còn tính năng lưu trữ tệp vật lý được ghi nhận ngoài phạm vi MVP hiện tại.

---

## 2. Các Quyết định Thiết kế Giai đoạn 0 cần chốt (`PQ1–PQ6`)

| Mã | Hạng mục quyết định | Phương án đề xuất (Recommended) | Ghi chú triển khai |
|---|---|---|---|
| **PQ1** | **Tái sử dụng nền `origin/dev` & hợp nhất xác minh email** | Đồng bộ `0009_personal_workspaces` (`app/modules/personal/`) từ `origin/dev` và **dùng chung** bảng `email_verification_tokens` + `users.email_verified_at` với luồng Business/Customer. | Mở khóa đăng ký Personal trên `prod`/`production` sau khi xác minh email hoàn tất. |
| **PQ2** | **Mô hình sở hữu đa ngữ cảnh trong CSDL** | Dùng cột khóa ngoại tường minh (`organization_id`, `project_id`, `personal_workspace_id`) kèm **`CHECK` constraint XOR** ở DB thay vì cặp `owner_type + owner_id` không có khóa ngoại. | Trên `requests`: Business/Customer phải có `(organization_id NOT NULL AND project_id NOT NULL AND personal_workspace_id IS NULL)`; Personal phải có `(personal_workspace_id NOT NULL AND organization_id IS NULL AND project_id IS NULL)`. |
| **PQ3** | **Chống dò email (Anti-Enumeration)** | `POST /api/v1/auth/personal/register` và `POST /api/v1/auth/password-reset/request` luôn trả `202 Accepted` với thông điệp trung tính; không trả `409 EMAIL_ALREADY_REGISTERED` tiết lộ email đã tồn tại. | Nếu email đã tồn tại chưa xác minh hoặc đã xác minh, xử lý nội bộ (gửi lại nhắc nhở an toàn hoặc bỏ qua có rate-limit) mà không lộ ra HTTP response. |
| **PQ4** | **Quản lý Context & Chuyển đổi ngữ cảnh** | Thêm `GET /api/v1/auth/contexts` (trả danh sách ngữ cảnh thật từ DB: Personal workspace, Organizations qua `Membership ACTIVE`, Customer Projects qua `ProjectMember ACTIVE`) và `POST /api/v1/auth/contexts/switch`. | Personal token (`scope="personal"`) chỉ đọc/ghi dữ liệu `personal_workspace_id`, không tự cấp quyền Business hay Customer. |
| **PQ5** | **AI, NodeType & Approval trong Personal** | Personal dùng chung `LLMProvider`, `WorkflowValidator` (7 tầng) và Temporal, nhưng giới hạn node/tool an toàn qua `PERSONAL_ALLOWED_NODE_TYPES`; mọi hành động rủi ro cần `ApprovalRequest` do chính chủ workspace (`approver_user_id`) duyệt theo `parameter_hash`. | AI dùng danh tính dịch vụ hệ thống tách biệt cho Personal; chặn tuyệt đối mọi grant/connector thuộc tổ chức. |
| **PQ6** | **Chính sách Retention, Export & Xóa tài khoản** | Export chỉ xuất dữ liệu thuộc `personal_workspace_id`. Yêu cầu xóa thu hồi ngay mọi `PersonalRefreshTokenSession`, khóa `PersonalWorkspace` (`is_active=False`, `scheduled_purge_at = now + 30 ngày` cấu hình qua `PERSONAL_DELETION_RETENTION_DAYS`). | Nếu cùng `user_id` vẫn còn `Membership` hoặc `ProjectMember` đang hoạt động: **tuyệt đối không xóa `users` hay dữ liệu Business/Customer**, chỉ đóng và dọn `PersonalWorkspace`. |

---

## 3. Thiết kế Cơ sở Dữ liệu & Migration Chi tiết

> **Quy tắc bắt buộc:** Mọi thay đổi bảng cũ (`ALTER COLUMN`, thêm `CHECK` constraint, đổi `UniqueConstraint` thành partial unique index) phải sử dụng `op.batch_alter_table(...)` để chạy mượt trên cả **SQLite (test)** và **PostgreSQL (staging/production)**.

### 3.1 Bảng mới / mở rộng cho Danh tính & Quyền riêng tư

1. **`users`:** Bổ sung `email_verified_at` (`DateTime(timezone=True)`, `nullable=True`).
2. **`personal_workspaces`:** (Kế thừa `0009` + mở rộng) `id`, `user_id` (`FK -> users.id`, unique), `name`, `settings_json` (`JSONType`, default `{}`), `is_active`, `deletion_requested_at` (`nullable`), `scheduled_purge_at` (`nullable`), `created_at`, `updated_at`.
3. **`personal_refresh_token_sessions`:** (Từ `0009`) `id`, `user_id`, `workspace_id`, `jti` (unique), `token_hash` (unique), `expires_at`, `revoked_at`, `replaced_by_jti`.
4. **`email_verification_tokens`:** Dùng chung với Business/Customer (`id`, `user_id`, `email`, `token_hash` unique, `expires_at`, `used_at`, `sent_at`, `created_at`, `updated_at`).
5. **`password_reset_tokens`:** `id`, `user_id` (`FK -> users.id ON DELETE CASCADE`), `token_hash` (`String(64)`, unique SHA-256), `expires_at`, `used_at` (`nullable`), `created_at`, `updated_at`.
6. **`personal_data_exports`:** `id`, `user_id` (`FK -> users.id ON DELETE CASCADE`), `workspace_id` (`FK -> personal_workspaces.id ON DELETE CASCADE`), `status` (`PENDING` \| `READY` \| `EXPIRED`), `bundle_json` (`JSONType`), `expires_at`, `created_at`, `updated_at`.
7. **`personal_activity_events`:** `id`, `workspace_id` (`FK -> personal_workspaces.id ON DELETE CASCADE`), `user_id` (`FK -> users.id ON DELETE CASCADE`), `event_type`, `resource_type`, `resource_id`, `summary`, `metadata_json`, `occurred_at` — Tách biệt hoàn toàn khỏi `audit_logs` doanh nghiệp.

### 3.2 Mở rộng Dual-Scope + XOR `CHECK` trên các bảng dùng chung

| Nhóm giai đoạn | Bảng được mở rộng | Thay đổi cột & Ràng buộc toàn vẹn |
|---|---|---|
| **Giai đoạn 2 (`requests`)** | `requests`, `human_tasks`, `request_messages`, `request_attachments`, `request_participants` | - `organization_id` -> `nullable=True`; thêm `personal_workspace_id` (`nullable=True`, `FK -> personal_workspaces.id ON DELETE CASCADE`, indexed).<br>- `CHECK` XOR: `(organization_id IS NOT NULL AND personal_workspace_id IS NULL) OR (organization_id IS NULL AND personal_workspace_id IS NOT NULL)`.<br>- Trên `requests`: bổ sung `project_id` vào `CHECK` (`(organization_id IS NOT NULL AND project_id IS NOT NULL AND personal_workspace_id IS NULL) OR (organization_id IS NULL AND project_id IS NULL AND personal_workspace_id IS NOT NULL)`).<br>- `requester_membership_id`, `author_membership_id`, `uploaded_by_membership_id` -> `nullable=True`; bổ sung `requester_user_id`, `author_user_id`, `uploaded_by_user_id`.<br>- Thay `uq_requests_org_number` / `uq_requests_org_idempotency` bằng **partial unique indexes** riêng cho `organization_id IS NOT NULL` và `personal_workspace_id IS NOT NULL`. |
| **Giai đoạn 3 (`workflows` & `observability`)** | `workflow_definitions`, `workflow_versions`, `workflow_runs`, `workflow_node_runs`, `workflow_replan_proposals`, `outbox_events` | - `organization_id` -> `nullable=True`; thêm `personal_workspace_id` + XOR `CHECK`.<br>- Partial unique index cho `(personal_workspace_id, code)` trên `workflow_definitions` và `(personal_workspace_id, idempotency_key)` trên `workflow_runs`.<br>- `workflow_definitions`, `workflow_versions`, `workflow_runs`: giữ `created_by_user_id` / `started_by_user_id` (`users.id`), thêm `scope_type` (`ENTERPRISE` \| `PERSONAL`). |
| **Giai đoạn 4 (`ai`, `governance`, `verification`, `memory`)** | `request_analyses`, `agent_tasks`, `agent_runs`, `llm_call_records`, `memory_items`, `policy_decisions`, `approval_requests`, `approval_decisions`, `permission_grants`, `verification_runs`, `execution_evidence` | - `organization_id` -> `nullable=True`; thêm `personal_workspace_id` + XOR `CHECK`.<br>- `approval_decisions.approver_membership_id` -> `nullable=True`; thêm `approver_user_id` (`FK -> users.id`, nullable) + `CHECK` bảo đảm có ít nhất một người duyệt hợp lệ.<br>- `memory_items` mặc định `access_classification = "PERSONAL_PRIVATE"` (hoặc lọc chặt `personal_workspace_id`). |

---

## 4. Thiết kế API Contract & Mã lỗi Chuẩn (9 nhóm)

| Nhóm API | Method & Path dự kiến (`/api/v1/...`) | Dependency bảo mật | Quy tắc & Bảo mật chính |
|---|---|---|---|
| **1. Personal Auth** | `POST /auth/personal/register`<br>`POST /auth/personal/login`<br>`POST /auth/personal/refresh`<br>`POST /auth/personal/logout`<br>`POST /auth/personal/logout-all`<br>`POST /auth/email-verification/resend`<br>`POST /auth/email-verification/verify`<br>`POST /auth/password-reset/request`<br>`POST /auth/password-reset/confirm`<br>`POST /auth/password/change` | Public cho `register`, `login`, `refresh`, `verify`, `password-reset/*`; `get_current_user` / `get_current_personal_actor` cho còn lại | - `register` & `password-reset/request` trả `202` trung tính (chống dò email).<br>- Rate-limit gửi lại xác minh email.<br>- Đổi/khôi phục mật khẩu thu hồi ngay toàn bộ refresh session.<br>- Không cần `organization_slug` hay `Membership`. |
| **2. Context** | `GET /auth/contexts`<br>`POST /auth/contexts/switch` | `get_current_user` | Trả danh sách context thật từ CSDL: `personal` (nếu có workspace active), `enterprise` (các `Membership ACTIVE`), `customer_projects` (các `ProjectMember ACTIVE` + `Project ACTIVE`). Không suy quyền từ email/domain. |
| **3. Personal Workspace** | `GET /personal/me`<br>`PATCH /personal/workspace` | `get_current_personal_actor` | Đọc/cập nhật tên và cài đặt của đúng `actor.workspace_id`; bỏ qua mọi `workspace_id` từ client. |
| **4. Requests / Tasks** | `GET /personal/requests`, `POST /personal/requests`<br>`GET/PATCH/DELETE /personal/requests/{request_id}`<br>`POST /personal/requests/{request_id}/messages`<br>`GET/POST /personal/tasks`<br>`POST /personal/tasks/{task_id}/claim\|complete\|block` | `require_verified_personal_actor` | Mọi truy vấn lọc `personal_workspace_id == actor.workspace_id AND organization_id IS NULL`. Không thuộc workspace -> trả `404 NOT_FOUND`. Làm sạch PII & quét injection giống lõi Business. |
| **5. Workflows** | `GET /personal/workflows/node-types`<br>`POST /personal/workflows/validate`<br>`GET/POST /personal/workflows`<br>`POST /personal/workflows/{id}/versions`<br>`POST /personal/workflows/{id}/versions/{vid}/publish` | `require_verified_personal_actor` | Dùng chung bộ kiểm định 7 tầng (`validator.py`); chặn các `NodeType` hoặc resource scope thuộc doanh nghiệp. Mặc định mọi workflow Personal là riêng tư. |
| **6. Runtime & SSE** | `POST /personal/workflow-runs`<br>`GET /personal/workflow-runs`<br>`GET /personal/workflow-runs/{run_id}`<br>`POST /personal/workflow-runs/{run_id}/pause\|resume\|cancel`<br>`GET /personal/workflow-runs/{run_id}/events` *(SSE)* | `require_verified_personal_actor` | Khóa cứng `owner_scope` lúc khởi tạo; SSE và control signal kiểm tra `run.personal_workspace_id == actor.workspace_id`, sai trả `404`. |
| **7. AI & Governance** | `POST /personal/requests/{request_id}/analyze`<br>`POST /personal/workflows/propose`<br>`GET /personal/approvals`<br>`POST /personal/approvals/{approval_id}/decide`<br>`GET/POST /personal/memory/search` | `require_verified_personal_actor` | Chỉ gửi `sanitized_description` cho LLM; agent không đọc dữ liệu tổ chức/project khác; hành động rủi ro cao buộc qua `PolicyEngine` + xác nhận theo `parameter_hash`. |
| **8. History** | `GET /personal/history` | `get_current_personal_actor` | Trả dòng thời gian hoạt động, request và workflow run của đúng `personal_workspace_id`; không lộ `audit_logs` tổ chức. |
| **9. Account Privacy** | `POST /personal/privacy/export`<br>`GET /personal/privacy/exports/{export_id}`<br>`POST /personal/privacy/delete-request` | `get_current_personal_actor` | Export chỉ trích xuất dữ liệu `personal_workspace_id`. Delete thu hồi phiên Personal, đóng `PersonalWorkspace` theo retention; bảo toàn dữ liệu Business/Customer nếu user có nhiều context. |

### 4.1 Quy chuẩn Mã lỗi Personal
- Tài nguyên không thuộc `actor.workspace_id` -> **`404 NOT_FOUND`** (chống tiết lộ ID tồn tại).
- Token Business/Customer gọi tuyến Personal hoặc ngược lại -> **`401 INVALID_TOKEN_SCOPE`** / **`403 FORBIDDEN`**.
- Thao tác nghiệp vụ khi chưa xác minh email -> **`403 EMAIL_VERIFICATION_REQUIRED`**.
- Gửi lại email xác minh quá nhanh -> **`429 EMAIL_VERIFICATION_RATE_LIMITED`**.

---

## 5. Phân quyền, Scope Bất biến trên Runtime Worker & Bảo mật AI

1. **Dependency cô lập tuyệt đối:**
   - `get_current_personal_actor`: giải mã token `scope="personal"`, kiểm tra `User.is_active == True` và `PersonalWorkspace(id=pwid, user_id=sub, is_active=True)`.
   - `require_verified_personal_actor`: kế thừa `get_current_personal_actor` và bắt buộc `user.email_verified_at IS NOT NULL`.
   - Mọi schema đầu vào (`CreatePersonalRequestIn`, `CreatePersonalWorkflowIn`, v.v.) **không nhận** `user_id`, `workspace_id`, `organization_id`, `membership_id` (nhờ `ContractModel` đặt `extra="forbid"` nên gửi thừa trường lạ sẽ bị `422 VALIDATION_ERROR` ngay lập tức).

2. **Đóng băng `OwnerScope` trên Temporal Worker:**
   - Khi khởi chạy `WorkflowRun` từ Personal, `WorkflowRunInput` lưu bất biến:
     `scope_type = "PERSONAL"`, `organization_id = None`, `personal_workspace_id = actor.workspace_id`, `started_by_user_id = actor.user_id`, `started_by_membership_id = None`.
   - Toàn bộ Temporal `Activities` (lưu `WorkflowNodeRun`, ghi `OutboxEvent`, gọi `ToolBroker`, ghi `ExecutionEvidence`) đọc scope trực tiếp từ `NodeExecutionInput` đã đóng băng, không suy ra từ prompt AI hay payload bước trước.

3. **Ranh giới AI & ToolBroker:**
   - `ToolBroker` kiểm tra `scope_type`: nếu là `PERSONAL`, từ chối mọi tool `github:*` gắn với `ConnectorInstallation` của tổ chức (trừ các tool/node nội sinh an toàn hoặc connector cá nhân có `PermissionGrant` gắn `personal_workspace_id`).
   - Không lưu hoặc ghi log secret/token/password thô; prompt luôn sử dụng `sanitized_description`.

---

## 6. Lộ trình Triển khai 6 Giai đoạn & Phối hợp với Luồng Business/Customer

| Giai đoạn | Phạm vi tệp tạo mới / chỉnh sửa | Công việc chính | Lệnh xác minh |
|---|---|---|---|
| **0. Khảo sát & Đồng bộ** | Tài liệu kế hoạch này *(đã xong)*; kiểm tra merge `0009` | Chốt `PQ1–PQ6`; đồng bộ `app/modules/personal/` & `0009_personal_workspaces` (nếu chọn `PQ1`). | `git status`, `py -3.11 -m pytest -q` |
| **1. Tài khoản Personal & Email Verification** | `app/modules/personal/models.py`, `schemas.py`, `service.py`, `router.py`, `dependencies.py`<br>`app/modules/identity/router.py`, `service.py` (`/auth/contexts*`)<br>`app/core/email.py`, `app/core/security.py`<br>`alembic/versions/00xx_personal_auth_and_verification.py` | Dùng chung bảng `email_verification_tokens`; thêm `password_reset_tokens`; sửa `register_personal` theo anti-enumeration (`202`) và mở khóa trên `prod` sau xác minh; bổ sung `/auth/contexts`, `/auth/contexts/switch`, `/auth/personal/logout-all`, quên/đổi mật khẩu. | `py -3.11 -m pytest tests/integration/test_personal_auth_and_privacy.py -q` |
| **2. Request, Task & Message Personal** | `alembic/versions/00xx_personal_requests_scope.py`<br>`app/modules/requests/models.py`, `repository.py`, `service.py`<br>`app/modules/personal/requests_router.py`, `requests_service.py` | Mở rộng `requests`, `human_tasks`, `request_messages`, `request_attachments`, `request_participants` hỗ trợ `personal_workspace_id` + XOR `CHECK`; triển khai CRUD Request/Task/Message cho Personal (tái sử dụng `intake`, `serialize` an toàn). | `py -3.11 -m pytest tests/integration/test_personal_requests_tasks.py tests/security/test_personal_isolation.py -q` |
| **3. Workflow, Temporal Runtime & SSE Personal** | `alembic/versions/00xx_personal_workflows_runtime.py`<br>`app/modules/workflows/models.py`, `repository.py`, `service.py`<br>`app/modules/runtime/contracts.py`, `activities.py`, `workflows.py`, `service.py`<br>`app/modules/observability/models.py`, `outbox.py`, `sse.py`<br>`app/modules/personal/workflows_router.py` | Mở rộng bảng workflow/run/outbox; cập nhật `WorkflowRunInput` hỗ trợ `OwnerScope` bất biến; nối `validator.py` 7 tầng, Temporal pause/resume/cancel và luồng SSE `/api/v1/personal/workflow-runs/{run_id}/events`. | `py -3.11 -m pytest tests/integration/test_personal_workflows_runtime_sse.py -q` |
| **4. AI, Governance & Memory Personal** | `alembic/versions/00xx_personal_ai_governance_memory.py`<br>`app/modules/ai_intelligence/*`, `app/modules/governance/*`, `app/modules/memory/*`, `app/modules/verification/*` | Mở rộng `personal_workspace_id` + XOR `CHECK`; tích hợp phân tích AI, đề xuất workflow, policy/approval (`approver_user_id`), `PermissionGrant` và `pgvector` Memory cho Personal; chặn chéo tổ chức và connector doanh nghiệp. | `py -3.11 -m pytest tests/integration/test_personal_ai_and_governance.py -q` |
| **5. History & Quyền riêng tư (Export/Delete)** | `alembic/versions/00xx_personal_privacy_history.py`<br>`app/modules/personal/privacy_service.py`, `history_service.py`, `router.py` | Xây dựng bảng `personal_data_exports` & `personal_activity_events`; triển khai `GET /personal/history`, `POST /personal/privacy/export`, `POST /personal/privacy/delete-request` (bảo toàn Business/Customer context khi user đa vai trò). | `py -3.11 -m pytest tests/integration/test_personal_auth_and_privacy.py -q` |
| **6. Phát hành, Migration & Bàn giao** | Toàn bộ test tích hợp/bảo mật/E2E, tài liệu OpenAPI, runbook | Kiểm thử `alembic upgrade head` + `downgrade` + dữ liệu Business/Customer hiện hữu không đổi quyền; cập nhật tài liệu bàn giao Frontend. | `py -3.11 -m pytest -q` (100% pass) |

> **Phối hợp triển khai với luồng Business/Customer:** Khi thực hiện cả hai kế hoạch trên cùng nhánh, **Giai đoạn 1 (Xác minh email)** được triển khai **một lần duy nhất** dùng chung cho cả Business/Customer và Personal, tránh trùng lặp bảng `email_verification_tokens` và dịch vụ gửi email.

---

## 7. Bộ Kiểm thử Bắt buộc & Điều kiện Bàn giao Frontend

### 7.1 Ánh xạ 1-1 Bộ kiểm thử bắt buộc trong `BACKEND_PERSONAL_USER_SCENARIO.md`

| STT | Ca kiểm thử bắt buộc theo kịch bản | Tệp kiểm thử mục tiêu |
|---|---|---|
| 1 | Đăng ký và đăng nhập thành công khi User không có Membership; email chưa xác minh bị chặn các chức năng yêu cầu xác minh | `tests/integration/test_personal_auth_and_privacy.py` |
| 2 | Email trùng (không lộ qua response), token hết hạn, token dùng lại, gửi lại liên tục (rate-limit) và khôi phục mật khẩu | `tests/integration/test_personal_auth_and_privacy.py` |
| 3 | Personal user A không thể list/read/update/delete request, task, message, workflow, version, run, memory, attachment/helper, SSE của user B (trả `404`) | `tests/security/test_personal_isolation.py` |
| 4 | Thử gửi `user_id`, `workspace_id`, `organization_id` hoặc `membership_id` trong body/query bị từ chối (`422`) hoặc không làm đổi scope | `tests/security/test_personal_isolation.py` |
| 5 | Personal-only user gọi API Business (`/departments`, `/users`, `/requests`, `/audit-logs`, `/connectors`, `/metrics/*`) bị từ chối `401`/`403` | `tests/security/test_personal_isolation.py` |
| 6 | User có nhiều context chuyển context hợp lệ qua `/auth/contexts/switch`; quyền Customer chỉ có sau khi chấp nhận lời mời project | `tests/integration/test_personal_auth_and_privacy.py` |
| 7 | Background worker Temporal, retry, pause/resume/cancel và SSE giữ đúng `personal_workspace_id` ban đầu | `tests/integration/test_personal_workflows_runtime_sse.py` |
| 8 | AI không nhận secret/PII thô; tool call ngoài scope hoặc thiếu grant bị chặn; hành động rủi ro phải qua policy/approval | `tests/integration/test_personal_ai_and_governance.py` |
| 9 | Migration không làm thay đổi quyền hoặc dữ liệu của Membership, Business và Customer hiện hữu | `tests/integration/test_migrations_and_health.py` |
| 10 | Logout/thu hồi phiên & đổi mật khẩu làm refresh token cũ mất hiệu lực; khóa tài khoản hoặc yêu cầu xóa chặn request tiếp theo và không xóa nhầm dữ liệu Business/Customer | `tests/integration/test_personal_auth_and_privacy.py` |

### 7.2 Điều kiện bàn giao cho Frontend
- Backend cung cấp `GET /api/v1/auth/contexts` trả rõ các ngữ cảnh khả dụng và tập quyền trong ngữ cảnh đang chọn.
- Personal UI chỉ hiển thị dữ liệu, workflow, AI capability và lịch sử cá nhân mà backend trả về.
- Frontend không tự tạo role, không suy quyền từ domain email, không tự gửi `organization_id`/`membership_id`/`workspace_id` để xin quyền.
- API docs mô tả rõ trạng thái xác minh email, mã lỗi xác thực, `404` cô lập, `403 EMAIL_VERIFICATION_REQUIRED`, `429` rate-limit và hành vi export/delete theo retention policy.
