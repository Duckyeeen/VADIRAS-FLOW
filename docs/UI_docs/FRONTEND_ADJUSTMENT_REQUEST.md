# VADIRAS FLOW — YÊU CẦU ĐIỀU CHỈNH & ĐỒNG BỘ FRONTEND VỚI BACKEND

> **Tài liệu đầu vào:** `docs/UI_docs/UI_FEATURES_BUSINESS.md`, `docs/UI_docs/UI_FEATURES_CUSTOMER.md`, `docs/UI_docs/UI_FEATURES_PERSONAL.md`  
> **Đối chiếu mã nguồn Backend:** `app/api/v1.py`, `app/modules/*/router.py`, `app/modules/*/schemas.py`, `app/modules/*/service.py`, `data/seeds/demo_seed.py`, `docs/FRONTEND_HANDOVER_BUSINESS_CUSTOMER_PERSONAL.md`  
> **Mục tiêu:** Liệt kê toàn bộ phần còn thiếu, sai lệch schema/endpoint/RBAC giữa UI hiện tại (`FrontEnd/vadiras-flow-frontend/src/`) với Backend FastAPI `/api/v1` hiện hành để Frontend Dev chỉnh sửa và tích hợp Live API (`VITE_USE_MOCK_DATA=false`).

---

## 1. Quy tắc kỹ thuật & Bảo mật bắt buộc chung

1. **Schema nghiêm ngặt (`ContractModel` với `extra="forbid"`):**
   - Toàn bộ request body gửi lên Backend đều chặn trường lạ (`extra="forbid"`). Tuyệt đối không gửi kèm trường UI nội bộ, các field tọa độ/render của `@xyflow/react` (`position`, `measured`, `selected`, `dragging`, ...), hay các trường ngữ cảnh bảo mật như `organization_id`, `customer_account_ref`, `user_id`, `personal_workspace_id` — nếu gửi thừa FastAPI sẽ trả `422 Unprocessable Entity`.
2. **Định dạng lỗi thống nhất từ Backend:**
   - Mọi lỗi nghiệp vụ/xác thực trả về JSON dạng:
     ```json
     {
       "error": {
         "code": "ERROR_CODE",
         "message": "Thông báo tiếng Việt",
         "details": [],
         "correlation_id": "uuid"
       }
     }
     ```
   - Frontend API client phải đọc `error.code`, `error.message` và `error.correlation_id` thay vì chỉ đọc `detail`.
3. **Chống tạo trùng lặp (`Idempotency-Key`):**
   - Bắt buộc sinh UUID v4 cho header `Idempotency-Key` ở các thao tác tạo yêu cầu và khởi chạy quy trình:
     - `POST /api/v1/requests`
     - `POST /api/v1/customer/projects/{project_id}/requests`
     - `POST /api/v1/personal/requests`
     - `POST /api/v1/personal/workflow-runs`
     - `POST /api/v1/workflow-runs`
   - Client phải xử lý cả HTTP `201 Created` (tạo mới) lẫn HTTP `200 OK` (idempotent replay, với `workflow-runs` kiểm tra cờ `idempotent_replay: true`) và `202 Accepted` (`POST /api/v1/workflow-runs`).
4. **Tắt toàn bộ nút/luồng giả lập khi chạy Live (`VITE_USE_MOCK_DATA=false`):**
   - Ẩn hoàn toàn nút `Xác minh ngay (Demo)` trên `PersonalWorkspaceScreen` (chỉ xác minh qua token email thật `/auth/email-verification/verify`).
   - Ẩn bộ chuyển vai trò giả lập cứng trên Topbar (`VDR-E-0002` / `VDR-C-0003`); mọi quyền/ngữ cảnh phải đọc từ `GET /api/v1/auth/me` (Enterprise), `GET /api/v1/personal/me` (Personal) và `GET /api/v1/auth/contexts` (Global).

---

## 2. Danh sách hạng mục điều chỉnh theo độ ưu tiên (`P0` / `P1` / `P2`)

### 2.1. P0 — Blocker (Sai lệch hợp đồng API / Auth / RBAC gây lỗi `401`/`403`/`404`/`422` khi nối Live)

#### [P0-1] Cụm màn hình Auth & Quản lý Tài khoản (Chưa có luồng thật)
- **Thực trạng UI:** Chưa có cụm màn hình Login 3 luồng, Register tự phục vụ, Verify Email, Forgot/Reset Password, Change Email, Change Password; nút `Cài đặt tài khoản` ở Sidebar đang chỉ hiện Toast.
- **Yêu cầu điều chỉnh:**
  1. **Màn hình Đăng nhập (3 chế độ):**
     - Tab **Cá nhân (Personal):** `POST /api/v1/auth/personal/login` (`{ email, password }`) -> nhận `TokenResponse` (`scope="personal"`).
     - Tab **Khách hàng / Tài khoản độc lập:** `POST /api/v1/auth/account/login` (`{ email, password }`) -> nhận `TokenResponse` (`scope="user"`).
     - Tab **Doanh nghiệp (Enterprise):** `POST /api/v1/auth/login` (`{ email?, login_code?, password, organization_slug? }`, bắt buộc ít nhất `email` hoặc `login_code`) -> nhận `TokenResponse` (`scope="enterprise"`).
  2. **Màn hình Đăng ký tự phục vụ:**
     - Personal: `POST /api/v1/auth/personal/register` (`{ full_name, email, password (min 12) }`) -> `202 GenericAcceptedOut`.
     - Account/Customer: `POST /api/v1/auth/account/register` (`{ full_name, email, password (min 12) }`) -> `202 GenericAcceptedOut`.
     - **Bắt buộc Anti-Enumeration:** Luôn hiển thị thông báo trung tính sau `202 Accepted`, không báo email đã tồn tại hay chưa.
  3. **Xác minh Email (`/verify-email?token=...` hoặc nhập token thủ công):**
     - Gọi `POST /api/v1/auth/email-verification/verify` (`{ token (16..512 chars) }`).
     - Bảo mật URL token: không log token ra console/analytics/storage dài hạn; gọi `window.history.replaceState` xóa `?token=...` ngay sau khi gửi API.
     - Banner khi `email_verified === false`: nút **"Gửi lại email xác minh"** gọi `POST /api/v1/auth/email-verification/resend` (hoặc `/send`), xử lý `429 EMAIL_VERIFICATION_RATE_LIMITED` bằng đếm ngược cooldown.
  4. **Quên / Đặt lại mật khẩu:**
     - Bước 1: `POST /api/v1/auth/password-reset/request` (`{ email }`) -> `202 GenericAcceptedOut` (thông báo trung tính).
     - Bước 2: `POST /api/v1/auth/password-reset/confirm` (`{ token, new_password (min 12) }`) -> `200 GenericAcceptedOut`.
  5. **Cài đặt tài khoản (thay thế Toast `Cài đặt tài khoản` ở Sidebar):**
     - **Đổi Email:** `PATCH /api/v1/auth/account/email` (`{ new_email, current_password }`) -> trả `EmailVerificationStatusOut` với `email_verified: false`. UI bắt buộc cập nhật trạng thái về chưa xác minh và hiện banner nhắc xác minh email mới.
     - **Đổi Mật khẩu:** `POST /api/v1/auth/password/change` (`{ current_password, new_password (min 12) }`) -> Backend thu hồi toàn bộ refresh token. Sau khi `200 OK`, Frontend **bắt buộc xóa sạch token cục bộ + cache và điều hướng về Login**.

#### [P0-2] Context Switcher & Quản lý Token tách biệt theo 3 JWT Scopes
- **Thực trạng UI:** Bộ chuyển ngữ cảnh trên Topbar hiện chuyển state cục bộ với 3 ngữ cảnh mẫu cứng (`VDR`, `PRJ-ACME-01`, `Minh Anh`), chưa gọi API chuyển token hay dọn cache.
- **Yêu cầu điều chỉnh:**
  1. Gọi `GET /api/v1/auth/contexts` (`UserContextsOut`) để hiển thị đúng danh sách tài nguyên thực người dùng sở hữu:
     - `personal_workspace` (`{ workspace_id, name }` hoặc `null`)
     - `organizations[]` (`{ organization_id, organization_slug, organization_name, membership_id, user_kind, roles }`)
     - `customer_projects[]` (`{ project_id, project_code, project_name, organization_id, organization_name, project_role }`)
  2. Khi chuyển sang `personal` hoặc `enterprise`: gọi `POST /api/v1/auth/contexts/switch` (`{ target_scope: "personal" | "enterprise" | "user", organization_slug?: string | null }`), lưu cặp `access_token`/`refresh_token` mới đúng `scope` và **xóa sạch toàn bộ client state/cache** (React Query/Redux/SWR) để chống rò rỉ dữ liệu chéo workspace.
  3. Khi chọn một dự án trong `customer_projects[]`: điều hướng tới `/customer/projects/{project_id}` (nếu đang giữ token `enterprise`/`personal`, có thể dùng trực tiếp hoặc switch sang `"user"` vì `/customer/projects/...` chấp nhận `get_current_user` ở cả 3 scope).
  4. **Refresh & Logout đúng endpoint theo `scope` hiện hành:**
     - `enterprise`: `/api/v1/auth/refresh` & `/api/v1/auth/logout`
     - `user`: `/api/v1/auth/account/refresh` & `/api/v1/auth/account/logout`
     - `personal`: `/api/v1/auth/personal/refresh` & `/api/v1/auth/personal/logout` (+ `/api/v1/auth/personal/logout-all`)
     - Nếu gặp `401 REFRESH_TOKEN_REUSED`: đăng xuất ngay lập tức và xóa toàn bộ phiên cục bộ.

#### [P0-3] Sửa sai lệch RBAC Permission & Tài khoản mẫu Business
- **Thực trạng UI (`UI_FEATURES_BUSINESS.md` §1.1):**
  - Khai báo 3 quyền **không tồn tại** trên Backend: `memory:read`, `memory:promote`, `connectors:read`.
  - Thiếu 3 quyền **thực tế có** trên Backend: `agents:read`, `project_invitations:manage`, `project_members:manage`.
  - Gắn nhầm tài khoản demo: UI ghi `Trưởng phòng / Admin` là `VDR-E-0002` (16 quyền) và `Kiểm toán Bảo mật` là `VDR-C-0003` có `approvals:decide` và `audit:read`. Thực tế trong `data/seeds/demo_seed.py`:
    - `admin@vadiras.local` (`VDR-M-0001`, phòng `MANAGEMENT`, role `admin`) mới là tài khoản sở hữu đủ 16 quyền.
    - `manager@vadiras.local` (`VDR-E-0002`, phòng `ENGINEERING`, role `department_manager`) chỉ có 14 quyền (**không có `audit:read`** và `requests:read_own`).
    - `security@vadiras.local` (`VDR-C-0003`, phòng `SECURITY`, role `security_auditor`) có 6 quyền: `departments:read`, `requests:read_all`, `tasks:read`, `approvals:decide`, `audit:read`, `agents:read`.
- **Yêu cầu điều chỉnh:**
  - Cập nhật enum `Permission` trên UI khớp 100% với 16 quyền Backend (chi tiết tại Mục 3).
  - Bỏ kiểm tra `memory:read`, `memory:promote`, `connectors:read` (Backend cho phép nhân viên `EMPLOYEE` đọc Memory/Connectors, và dùng `requests:update` cho tạo Memory/cập nhật GitHub installation & reconcile, `workflows:manage` cho promote Memory).
  - Cập nhật điều kiện hiển thị Sidebar & nút bấm theo đúng quyền thực tế của API (ví dụ `AuditCenter` thực tế Backend cho phép nhân viên có một trong các quyền `approvals:decide`, `users:read`, `requests:read_all`; `AiCenter` dùng `agents:read` cho `/agents` và `workflows:manage` hoặc `requests:read_all` cho `/metrics/*`).

#### [P0-4] Sửa các sai lệch Payload, Enum & Endpoint gây lỗi `422`/`404`
1. **`PriorityLevel` trên tạo/lọc Request (Business & Customer & Personal):**
   - UI đang dùng `P1`, `P2`, `P3`.
   - Backend `PriorityLevel` bắt buộc là: `P1_CRITICAL`, `P2_HIGH`, `P3_MEDIUM`, `P4_LOW`. Cần gửi đúng mã enum lên API (chỉ hiển thị nhãn rút gọn `P1`–`P4` ở tầng UI).
2. **`HumanTaskStatus` & `CompleteHumanTaskIn` (`TasksScreen`):**
   - UI đang lọc `Đang xử lý` là `IN_PROGRESS`? Backend `HumanTaskStatus` là: `OPEN`, `CLAIMED`, `COMPLETED`, `BLOCKED`, `CANCELLED` (không có `IN_PROGRESS`).
   - `POST /api/v1/tasks/{task_id}/complete` yêu cầu `{ completion_note: string (min 1), evidence: object }`. UI hiện có ô `Liên kết bằng chứng` (chuỗi) -> phải gói vào object JSON, ví dụ `{ "evidence_url": "..." }` hoặc `{}` khi bỏ trống (không gửi string hoặc `null`).
3. **`POST /api/v1/governance/evaluate` (`ApprovalCenterScreen`):**
   - UI hiện chỉ nhập `action` và `resource_scope`.
   - Backend `GovernanceEvaluateIn` (`extra="forbid"`) **bắt buộc** có `actor_id` (`min_length=1`). Đồng thời bổ sung điều khiển cho các trường mà rule engine sử dụng (`actor_type`, `side_effect_class`, `impact_score` 1..5, `likelihood_score` 1..5, `estimated_cost_usd`, `max_cost_usd`, `request_type`, `parameters`, `injection_flags`).
4. **`POST /api/v1/workflow-runs/{run_id}/replan` (`ExecutionDetailScreen`):**
   - UI hiện chỉ có modal nhập `reason`.
   - Backend `ReplanWorkflowRunIn` bắt buộc `{ reason (5..1000 chars), proposed_graph: dict }` — UI phải gửi kèm `proposed_graph` hợp lệ (lấy/chỉnh từ graph hiện tại hoặc chọn phiên bản đề xuất).
5. **Khác biệt endpoint Publish Workflow & Decide Approval giữa Business và Personal:**
   - **Publish:** Business dùng `POST /api/v1/workflows/{workflow_id}/publish` (body `{ version_id?: string | null }`); Personal dùng `POST /api/v1/personal/workflows/{workflow_id}/versions/{version_id}/publish` (không body).
   - **Approval Decision:** Business dùng `POST /api/v1/approvals/{approval_id}/decision` (`{ decision, rationale (min 3) }`); Personal dùng `POST /api/v1/personal/approvals/{approval_id}/decide` (`{ decision, rationale?, expected_parameter_hash? }`).
6. **`WorkflowGraphSpec` & Khởi chạy quy trình (`WorkflowBuilderScreen` & `WorkflowListScreen`):**
   - Viết mapper làm sạch JSON trước khi gửi `/workflows/validate`, `/workflows`, `/workflows/{id}/versions`: chỉ giữ đúng các trường trong `WorkflowGraphSpec`, `WorkflowNodeSpec`, `WorkflowEdgeSpec` (không gửi `schema_version`, `metadata`, hay các field đồ họa của React Flow).
   - Node `TRIGGER` bắt buộc `"config": { "source": "api" | "manual" | "webhook" | "schedule" }` (**chữ thường**).
   - Khi bấm `Chạy v{n}` ở `WorkflowListScreen`: mở modal chọn `request_id` (và `trigger_input` tùy chọn) để gọi `POST /api/v1/workflow-runs` (nhận `202 Accepted` -> điều hướng sang `ExecutionDetailScreen` với `run.id`).

---

### 2.2. P1 — Thiếu màn hình / tính năng lớn đã hoàn chỉnh trên Backend

#### [P1-1] Business — Cụm màn hình Quản lý Dự án Khách hàng (`/business/projects`)
- **Thực trạng UI:** Chưa có màn hình quản lý `Project`, `ProjectInvitation`, `ProjectMember` phía Business; form tạo Request chưa có chọn `project_id`.
- **Yêu cầu xây dựng mới:**
  1. **Danh sách & Tạo/Sửa Dự án (`projects:read`, `projects:manage`):**
     - `GET /api/v1/business/projects` (lọc `status`: `ACTIVE | CLOSED | ARCHIVED`, `customer_account_ref`, phân trang `page, page_size`).
     - `POST /api/v1/business/projects` (`{ code (2..64), name (2..200), description?, customer_account_ref (1..128) }`).
     - `GET /api/v1/business/projects/{project_id}` & `PATCH /api/v1/business/projects/{project_id}` (`{ name?, description?, customer_account_ref? }`).
     - Xử lý ràng buộc nghiệp vụ:
       - Nếu `project_kind === "INTERNAL_QUARANTINE"` (dự án cách ly nội bộ tạo do backfill): gắn nhãn `Cách ly nội bộ`, khóa nút Sửa / Đóng / Lưu trữ (`409 PROJECT_UNAVAILABLE`).
       - Nếu dự án đã có Request: khóa hoặc cảnh báo không sửa được `customer_account_ref` (`409 CUSTOMER_REF_IMMUTABLE`).
     - Nút **Đóng dự án** (`POST .../close`) và **Lưu trữ dự án** (`POST .../archive`) kèm `ConfirmDialog`.
  2. **Tab Lời mời (`project_invitations:manage` để tạo/gia hạn/thu hồi, `projects:read` để xem):**
     - `GET /api/v1/business/projects/{project_id}/invitations` (lọc `status`: `pending`, `accepted`, `declined`, `revoked`, `expired`; hiển thị thêm `seen_at`, `expires_at`, `responded_at`, `revoked_at`).
     - `POST /api/v1/business/projects/{project_id}/invitations` (`{ invited_email, role: "CUSTOMER_ADMIN" | "CUSTOMER_MEMBER" | "CUSTOMER_VIEWER", expires_in_hours (1..2160, default 168) }`).
     - `POST /api/v1/business/projects/{project_id}/invitations/{invitation_id}/revoke`.
  3. **Tab Thành viên (`project_members:manage` để gỡ, `projects:read` để xem):**
     - `GET /api/v1/business/projects/{project_id}/members` (lọc `status`: `ACTIVE | REMOVED`).
     - `DELETE /api/v1/business/projects/{project_id}/members/{member_id}`.
  4. **Cập nhật form tạo Request Business (`RequestsScreen`):**
     - Bổ sung dropdown tùy chọn `project_id` lấy từ `GET /api/v1/business/projects?status=ACTIVE` để truyền vào `CreateRequestIn.project_id` khi gọi `POST /api/v1/requests`.

#### [P1-2] Customer — Hoàn thiện các luồng thật thay thế Toast & hỗ trợ đa dự án
- **Thực trạng UI (`UI_FEATURES_CUSTOMER.md`):** Nút `Gửi yêu cầu mới`, mục Sidebar `Lời mời dự án` và `Cài đặt tài khoản` đang chỉ hiện Toast; mới dừng ở 1 dự án mẫu cứng `PRJ-ACME-01`; chưa tách riêng form `clarifications` và chưa xử lý `verification_required`.
- **Yêu cầu điều chỉnh:**
  1. **Danh sách Dự án & Routing động:** Gọi `GET /api/v1/customer/projects`, cho phép chuyển qua lại giữa các dự án Customer đang tham gia (`ACTIVE`) qua route `/customer/projects/:projectId`.
  2. **Form `Gửi yêu cầu mới` thật:** Modal/Form gọi `POST /api/v1/customer/projects/{project_id}/requests` kèm header `Idempotency-Key`. Body chỉ gồm `{ title, description, request_type?, priority?, impact?, urgency?, due_at?, metadata? }` (tuyệt đối không gửi `organization_id` hay `customer_account_ref`).
  3. **Màn hình / Drawer `Lời mời dự án` (`GET /api/v1/customer/invitations`):**
     - Nếu `verification_required === true`: ẩn danh sách, hiển thị banner + nút **"Xác minh email để xem lời mời"** (dẫn tới luồng xác minh/gửi lại email).
     - Khi mở xem lời mời `pending`: tự động gọi `POST /api/v1/customer/invitations/{invitation_id}/seen`.
     - Nút **Chấp nhận** -> `POST .../accept` (nhận `project_member_id`, cập nhật lại `GET /api/v1/customer/projects` và `GET /api/v1/auth/contexts`) và **Từ chối** -> `POST .../decline`.
  4. **Phản hồi & Làm rõ (`messages` vs `clarifications`):**
     - Bình luận thông thường: `POST /api/v1/customer/projects/{project_id}/requests/{request_id}/messages` (`{ body }`).
     - Khi `request.status === "NEEDS_INFORMATION"`: hiển thị khối **"Bổ sung thông tin làm rõ"** gọi `POST /api/v1/customer/projects/{project_id}/requests/{request_id}/clarifications` (`{ answer }`) để hệ thống tự mở lại trạng thái `OPEN`.
  5. **Xử lý lỗi cô lập `404 NOT_FOUND` & `403 LEGACY_CUSTOMER_ENDPOINT_DISABLED`:**
     - Nếu dự án bị Business đóng/lưu trữ hoặc user bị gỡ quyền (`404 NOT_FOUND`), hiển thị trạng thái *"Dự án không còn khả dụng hoặc bạn đã bị thu hồi quyền truy cập"* và điều hướng về danh sách dự án/lời mời.
     - Không bao giờ gọi `/api/v1/requests` khi ở vai trò Customer.

#### [P1-3] Personal — Xây dựng đầy đủ 7 màn con Sidebar & Hoàn thiện các nút Toast
- **Thực trạng UI (`UI_FEATURES_PERSONAL.md`):** Hiện chỉ có 1 màn tổng quan; 7 mục Sidebar (`Yêu cầu cá nhân`, `Tác vụ`, `Quy trình (11 bước)`, `Lượt chạy`, `Xác nhận rủi ro`, `Bộ nhớ riêng tư`, `Lịch sử`) và các nút `Tạo yêu cầu mới`, `Xưởng quy trình (11 bước)`, `Xuất dữ liệu (JSON)` đều đang là Toast placeholder.
- **Yêu cầu xây dựng & nối API đầy đủ cho 9 phân nhóm Personal:**
  1. **Hồ sơ & Cài đặt Workspace:**
     - Khởi tạo màn Personal bằng `GET /api/v1/personal/me` (endpoint này **chạy được kể cả trước khi xác minh email** để lấy cờ `email_verified`).
     - Cài đặt đổi tên/settings: `PATCH /api/v1/personal/workspace` (`{ full_name?, workspace_name?, settings? }`).
     - Nút `Đăng xuất mọi thiết bị`: `POST /api/v1/auth/personal/logout-all`.
  2. **Màn `Yêu cầu cá nhân` (`/personal/requests`):**
     - `GET /api/v1/personal/requests` (`page, page_size, status?`), `POST /api/v1/personal/requests` (kèm `Idempotency-Key`), `GET/PATCH/DELETE /api/v1/personal/requests/{request_id}`.
     - Trao đổi ghi chú: `POST /api/v1/personal/requests/{request_id}/messages` (`{ body }`).
     - AI cá nhân: nút `Phân tích AI` (`POST /api/v1/personal/requests/{request_id}/analyze`) và `Đề xuất quy trình` (`POST /api/v1/personal/workflows/propose` với `{ request_id, goal? }`).
  3. **Màn `Tác vụ` (`/personal/tasks`):**
     - `GET /api/v1/personal/tasks` (`page, page_size, status?, request_id?`), tạo tác vụ từ request `POST /api/v1/personal/requests/{request_id}/tasks`.
     - Hành động: `POST .../claim`, `POST .../complete` (`{ completion_note, evidence: {} }`), `POST .../block` (`{ blocked_reason }`).
  4. **Màn `Quy trình (11 bước)` (`/personal/workflows` & Studio):**
     - Nạp danh sách node động từ `GET /api/v1/personal/workflows/node-types` (chỉ có 11 node an toàn, không có `CONNECTOR_ACTION`; xử lý `403 PERSONAL_NODE_FORBIDDEN` nếu phát hiện node cấm).
     - `POST /api/v1/personal/workflows/validate` (`{ graph }`).
     - `GET /api/v1/personal/workflows`, `POST /api/v1/personal/workflows`, `POST /api/v1/personal/workflows/{workflow_id}/versions`, `POST /api/v1/personal/workflows/{workflow_id}/versions/{version_id}/publish`.
     - Lưu ý đồ thị Personal: `domain_pack` mặc định `"personal_core"`, `TRIGGER.config.source` chữ thường, nếu có `HUMAN_TASK` phải đi qua `VERIFICATION` (có non-empty `postconditions` & `evidence_sources`) trước `END`.
  5. **Màn `Lượt chạy` (`/personal/runs` & Run Detail + SSE):**
     - `GET /api/v1/personal/workflow-runs`, `POST /api/v1/personal/workflow-runs` (kèm `Idempotency-Key`), `GET /api/v1/personal/workflow-runs/{run_id}`.
     - Điều khiển `pause` / `resume` / `cancel`: **bắt buộc truyền JSON body** `{ reason: "..." }` (vì `PersonalRunControlIn` không có default `None` ở parameter router).
     - Luồng SSE: `GET /api/v1/personal/workflow-runs/{run_id}/events?once=false` dùng `fetch` + `ReadableStream` với Bearer token `scope="personal"`.
  6. **Màn `Xác nhận rủi ro` (`/personal/approvals`):**
     - `GET /api/v1/personal/approvals` (`page, page_size, status?`).
     - `POST /api/v1/personal/approvals/{approval_id}/decide`: gửi `{ decision, rationale?, expected_parameter_hash: approval.parameter_hash }`; xử lý `409 PARAMETER_HASH_MISMATCH` bằng cách tải lại dữ liệu approval mới nhất.
  7. **Màn `Bộ nhớ riêng tư` (`/personal/memory`):**
     - `GET /api/v1/personal/memory/search?q=...&top_k=5` (hiển thị kết quả trả về trong `items[]` — lưu ý schema Personal trả `items[]` không phải `hits[]` như Business).
     - Form thêm mục ghi nhớ mới: `POST /api/v1/personal/memory` (`{ title, content, memory_class?, request_type? }`).
  8. **Màn `Lịch sử` (`/personal/history`):**
     - `GET /api/v1/personal/history` (`page, page_size`) — chạy được kể cả trước khi xác minh email.
  9. **Quyền riêng tư (Export & Delete thật):**
     - `Xuất dữ liệu (JSON)`: gọi `POST /api/v1/personal/privacy/export` -> tải/mở `bundle` hoặc theo dõi qua `GET /api/v1/personal/privacy/exports/{export_id}` và trigger download file `.json`.
     - `Yêu cầu xóa không gian`: gọi `POST /api/v1/personal/privacy/delete-request` (`{ confirm_phrase: "DELETE" }`), hiển thị rõ `scheduled_purge_at` (30 ngày) và thông báo bảo toàn tài khoản `User` nếu `user_account_preserved === true`, sau đó đăng xuất khỏi phiên `personal`.
  10. **KPI & Gate xác minh email:**
     - Chỉ gọi các endpoint `/personal/requests`, `/personal/tasks`, `/personal/workflow-runs`, `/personal/approvals` khi `email_verified === true` để tránh hàng loạt lỗi `403 EMAIL_VERIFICATION_REQUIRED` ngay khi vừa đăng nhập tài khoản chưa xác minh.

---

### 2.3. P2 — Cập nhật chi tiết, bổ sung API còn thiếu trên các màn đã có

1. **`RequestsScreen` (Business):**
   - Mở rộng bộ lọc trạng thái đủ 8 giá trị `RequestStatus`: `OPEN`, `TRIAGED`, `NEEDS_INFORMATION`, `IN_PROGRESS`, `WAITING_APPROVAL`, `RESOLVED`, `REJECTED`, `CANCELLED`.
   - Bổ sung form chỉnh sửa điều phối (`PATCH /api/v1/requests/{request_id}`: `title`, `status`, `priority`, `impact`, `urgency`, `department_code`, `due_at`).
   - Nối thật tab `Trao đổi`: gửi `POST /api/v1/requests/{request_id}/messages` (`{ body, visibility: "INTERNAL_ONLY" | "CUSTOMER_VISIBLE", message_kind }`) và form trả lời làm rõ `POST /api/v1/requests/{request_id}/clarifications`.
   - Thêm nút tạo đầu việc thủ công từ Request: `POST /api/v1/requests/{request_id}/tasks`.
   - Nối thật AI & Xác minh: sau `POST /requests/{id}/analyze` (`202`), tải `GET /requests/{id}/analysis` (hiển thị `decision_summary`, `confidence_score`, `agent_runs[]`); nút `Đề xuất quy trình` gọi `POST /requests/{id}/propose-workflows` để nạp bản đề xuất vào `WorkflowBuilderScreen`; tab `Kết quả xác minh` gọi `GET /requests/{id}/verification` hiển thị `verification_runs[]` và `evidences[]`.
2. **`TasksScreen` (Business):**
   - Bổ sung bộ lọc `department_id` theo query `GET /api/v1/tasks`.
   - Trong Accordion kỹ thuật: schema `HumanTaskOut` chỉ có `workflow_run_id` (không có trường `node_id`), cần ẩn hoặc hiển thị `"—"` nếu không có dữ liệu.
3. **`WorkflowBuilderScreen` (Business):**
   - Nạp danh mục 12 node từ `GET /api/v1/workflows/node-registry` thay vì chỉ hardcode danh sách.
   - Inspector tab `Cấu hình bước` cần bổ sung đủ trường của `WorkflowNodeSpec`: `input_mapping`, `output_keys`, `timeout_seconds`, `retry_policy` (`max_attempts` 1..3, `initial_interval_seconds`, `backoff_coefficient`), `required_capabilities`, `resource_scope`, `risk_class` (`LOW|MEDIUM|HIGH|CRITICAL`), `estimated_cost_usd`.
   - Form tạo quy trình mới (`POST /api/v1/workflows`) cần nhập/sinh đủ `code`, `name`, `description`, `domain_pack` (mặc định `"enterprise_core"`), `request_type`.
4. **`ExecutionDetailScreen` & Danh sách Lượt chạy (Business):**
   - Bổ sung màn/tab danh sách lượt chạy gọi `GET /api/v1/workflow-runs` (lọc `status`, `request_id`).
   - Danh sách bước (`node_runs`) phải render động theo `node_runs.length` từ API thay vì cố định 7 bước.
   - Hỗ trợ đủ 11 trạng thái `WorkflowRunStatus`: `PENDING`, `RUNNING`, `PAUSED`, `WAITING_APPROVAL`, `WAITING_HUMAN_TASK`, `WAITING_EVENT`, `COMPLETED`, `PARTIALLY_COMPLETED`, `FAILED`, `CANCELLED`, `TIMED_OUT`.
   - Khối `Bằng chứng thực thi`: gọi `GET /api/v1/workflow-runs/{run_id}/evidence`, hiển thị đúng field của `ExecutionEvidenceOut` (`source_type`, `source_ref`, `resource_identifier`, `access_classification`, `content_hash`, `is_fresh`, `verification_rule`).
   - SSE `GET /api/v1/workflow-runs/{run_id}/events`: Backend gửi `snapshot`, các `outbox_events`, và tối đa sau 1s idle sẽ gửi event `ping` rồi kết thúc stream nếu run chưa ở trạng thái terminal -> client phải tự reconnect có backoff khi nhận `ping` hoặc stream đóng mà `status` chưa terminal.
5. **`DashboardScreen` & `AiCenterScreen` (Business):**
   - `AiCenterScreen`: gọi cả `GET /api/v1/agents` (lấy `display_name`, `capabilities`, `limits`, `status`) và `GET /api/v1/metrics/agents` (lấy `by_role[]`, `agent_success_rate`, `agent_failure_rate`), ghép theo `role_code` thay vì dùng số liệu tĩnh (`108`, `54`, `94,4%`, `5,6%`).
   - `DashboardScreen`: tích hợp thêm `GET /api/v1/metrics/automation` (tỷ lệ tự động hóa, thời gian duyệt trung bình) và `GET /api/v1/metrics/industries` nếu hiển thị breakdown theo `request_type` / `domain_pack`.
6. **`SystemModulesScreen` — Connectors / Memory / Audit (Business):**
   - **Connectors:** Nút `Kiểm tra đồng bộ` gọi thật `POST /api/v1/connectors/github/reconcile` (`ReconcileReportOut`); hiển thị danh sách `capabilities[]` và `recent_webhooks[]` từ `GET /connectors` và `GET /connectors/github/status`; bổ sung form đăng ký/cập nhật GitHub App `POST /api/v1/connectors/github/installations`.
   - **Memory:** Thêm bộ lọc `memory_class` (`REQUEST_MEMORY`, `WORKFLOW_MEMORY`, `EXECUTION_MEMORY`, `KNOWLEDGE_MEMORY`, `FEEDBACK_MEMORY`), `department_id`, `request_type`; hiển thị cảnh báo `advisory_notice` trên mỗi kết quả; bổ sung form `POST /api/v1/memory/items` (cần quyền `requests:update`) và nút `Thăng hạng` `POST /api/v1/memory/items/{item_id}/promote` (cần quyền `workflows:manage`).
   - **Audit:** `GET /api/v1/audit-logs` lọc theo UUID của `request_id` và `workflow_run_id` — nếu người dùng gõ mã hiển thị `REQ-...` / `RUN-...`, UI phải resolve sang UUID tương ứng trước khi truyền query param (nếu không sẽ trả 0 kết quả).
7. **`CustomerPortalScreen` (Customer):**
   - Bổ sung bộ lọc/hiển thị đầy đủ `RequestStatus` (`OPEN`, `TRIAGED`, `WAITING_APPROVAL`, `REJECTED`, `CANCELLED` bên cạnh 3 trạng thái hiện tại) và đủ `BusinessOutcome` (`PENDING`, `VERIFIED`, `PARTIALLY_VERIFIED`, `FAILED`, `UNVERIFIED`, `REJECTED`, `CANCELLED`).
   - Khối xác minh kết nối `GET /api/v1/customer/projects/{project_id}/requests/{request_id}/verification` hiển thị danh sách `verification_runs[]` và `evidences[]` (đã được Backend lọc `CUSTOMER_VISIBLE`).

---

## 3. Bảng đối chiếu quyền RBAC chính xác (UI vs Backend)

Nguồn chuẩn từ `data/seeds/demo_seed.py` và các `require_permission(...)` trong `app/modules/*/service.py`:

| Quyền trên UI hiện tại | Trạng thái trên Backend | Quyền chuẩn Backend tương ứng / Ghi chú |
| :--- | :---: | :--- |
| `departments:read` | Khớp | `GET /departments` |
| `users:read` | Khớp | `GET /users` |
| `requests:create` | Khớp | `POST /requests` |
| `requests:read_own` | Khớp | `GET /requests`, `GET /requests/{id}` (phạm vi của mình) |
| `requests:read_all` | Khớp | `GET /requests`, `analyze`, `propose-workflows`, `workflows` (xem), `approvals` (xem), `runs` (xem), `verification`, `metrics/*`, `sse` |
| `requests:update` | Khớp | `PATCH /requests/{id}`, `POST /approvals`, `POST /workflow-runs`, `pause/resume/cancel/replan`, `POST /connectors/github/installations` & `reconcile`, `POST /memory/items` |
| `tasks:read` | Khớp | `GET /tasks`, `GET /tasks/{id}` |
| `tasks:manage` | Khớp | `POST /requests/{id}/tasks`, `claim`, `complete`, `block` |
| `workflows:manage` | Khớp | `POST /workflows`, `versions`, `publish`, `POST /memory/items/{id}/promote` |
| `approvals:decide` | Khớp | `POST /approvals/{id}/decision` (và cho phép đọc `GET /audit-logs`) |
| `audit:read` | Khớp (nhưng lưu ý logic BE) | Backend `list_audit_logs_for_actor` kiểm tra `approvals:decide` \| `users:read` \| `requests:read_all`; trên UI có thể giữ check `audit:read` nhưng không gán quyền này cho `department_manager` (`VDR-E-0002`) |
| `projects:read` | Khớp | `GET /business/projects`, `GET .../invitations`, `GET .../members` |
| `projects:manage` | Khớp | `POST/PATCH /business/projects`, `close`, `archive` |
| `memory:read` | **Không tồn tại trên BE** | **Xóa khỏi UI** (`GET /memory/search` chỉ yêu cầu `EMPLOYEE`) |
| `memory:promote` | **Không tồn tại trên BE** | **Xóa khỏi UI** (`POST /memory/items/{id}/promote` yêu cầu `workflows:manage`) |
| `connectors:read` | **Không tồn tại trên BE** | **Xóa khỏi UI** (`GET /connectors*` chỉ yêu cầu `EMPLOYEE`; thao tác ghi/đồng bộ dùng `requests:update` hoặc `workflows:manage`) |
| *(Thiếu trên UI)* | **Có trên BE** | **Bổ sung `agents:read`**: `GET /agents`, `GET /agents/{agent_id}` |
| *(Thiếu trên UI)* | **Có trên BE** | **Bổ sung `project_invitations:manage`**: `POST .../invitations`, `POST .../invitations/{id}/revoke` |
| *(Thiếu trên UI)* | **Có trên BE** | **Bổ sung `project_members:manage`**: `DELETE .../members/{member_id}` |

---

## 4. Bảng xử lý mã lỗi Backend bắt buộc trên Frontend

| HTTP | `error.code` | Hành động UI bắt buộc |
| :---: | :--- | :--- |
| `401` | `MISSING_TOKEN`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `ACTOR_INACTIVE` | Thử refresh theo đúng `scope`; nếu thất bại thì xóa phiên và đẩy về Login đúng scope. |
| `401` | `REFRESH_TOKEN_REUSED`, `INVALID_REFRESH_TOKEN`, `REFRESH_TOKEN_EXPIRED` | Xóa ngay toàn bộ token & cache, đẩy về Login kèm cảnh báo phiên đã thu hồi. |
| `403` | `EMAIL_VERIFICATION_REQUIRED` | Hiện banner/màn hình xác minh email kèm nút `Gửi lại email xác minh` (`/auth/email-verification/resend`). |
| `403` | `LEGACY_CUSTOMER_ENDPOINT_DISABLED` | Điều hướng Customer về `/customer/projects/{project_id}`. |
| `403` | `PERSONAL_NODE_FORBIDDEN` | Chặn lưu/publish đồ thị Personal, highlight node cấm (`CONNECTOR_ACTION`). |
| `403` | `SELF_APPROVAL_FORBIDDEN`, `APPROVER_ROLE_INSUFFICIENT`, `PERMISSION_DENIED` | Khóa nút duyệt kèm giải thích SoD / thiếu vai trò / thiếu quyền. |
| `404` | `NOT_FOUND`, `REQUEST_NOT_FOUND`, `WORKFLOW_RUN_NOT_FOUND` | Hiển thị thông báo trung tính *"Tài nguyên không tồn tại hoặc không còn khả dụng"* (không lộ lý do tenant/project) và quay về danh sách. |
| `409` | `PROJECT_UNAVAILABLE`, `CUSTOMER_REF_IMMUTABLE` | Chuyển form dự án sang read-only hoặc khóa trường `customer_account_ref`. |
| `409` | `INVITATION_*` (`REVOKED`, `EXPIRED`, `ALREADY_ACCEPTED`, `ALREADY_DECLINED`, `CONFLICT`) | Gọi lại `GET` để đồng bộ trạng thái lời mời mới nhất. |
| `409` | `PARAMETER_HASH_MISMATCH`, `APPROVAL_ALREADY_DECIDED`, `APPROVAL_EXPIRED` | Reload danh sách/chi tiết approval mới nhất trước khi cho duyệt lại. |
| `409` | `CONFIRMATION_REQUIRED`, `WORKFLOW_NOT_PUBLISHED`, `INVALID_RUN_STATE`, `INVALID_TASK_TRANSITION` | Nhắc thao tác đúng (gõ `DELETE`, Publish trước khi Run, đồng bộ state). |
| `422` | `VALIDATION_ERROR` | Rà lại payload không gửi field thừa (`extra="forbid"`) và hiển thị lỗi từng trường theo `error.details`. |
| `429` | `EMAIL_VERIFICATION_RATE_LIMITED` | Khóa tạm nút Gửi lại email xác minh và đếm ngược cooldown. |

---

## 5. Checklist nghiệm thu cho Frontend Dev

- [ ] **P0 Auth & Context:** Đăng ký/Đăng nhập đủ 3 scope (`enterprise`, `user`, `personal`), Verify Email (`/verify-email`), Resend Email, Change Email (reset `email_verified=false`), Reset Password, Change Password (force re-login), Context Switcher (`GET /auth/contexts`, `POST /auth/contexts/switch`) xóa sạch cache khi đổi scope.
- [ ] **P0 RBAC & Schemas:** Sửa đúng 16 quyền RBAC và demo codes (`VDR-M-0001` admin, `VDR-E-0002` manager, `VDR-C-0003` auditor); sửa `PriorityLevel` (`P1_CRITICAL`..`P4_LOW`), `HumanTaskStatus` (`CLAIMED` thay `IN_PROGRESS`), `evidence: {}`, `governance/evaluate` (`actor_id`), `replan` (`proposed_graph`), endpoint publish/decide riêng cho Business vs Personal, mapper sạch `WorkflowGraphSpec` + `TRIGGER.config.source` chữ thường.
- [ ] **P1 Business Projects:** Hoàn thiện `/business/projects` (CRUD, Close/Archive, xử lý `INTERNAL_QUARANTINE` & `CUSTOMER_REF_IMMUTABLE`, Invitations, Members) và dropdown `project_id` khi tạo Request Business.
- [ ] **P1 Customer Portal:** Chọn nhiều dự án (`/customer/projects`), Form tạo Request thật (`Idempotency-Key`, không gửi `org_id`/`customer_account_ref`), Hộp lời mời (`/customer/invitations` với `verification_required`, `seen`, `accept`, `decline`), tách `messages` & `clarifications`, xử lý `404` khi mất quyền/đóng dự án.
- [ ] **P1 Personal Workspace:** Xây dựng đủ 7 màn con Sidebar đang là Toast + Cài đặt Workspace (`/personal/me`, `/personal/workspace`, `logout-all`) + Export JSON tải file + Delete Workspace (`confirm_phrase: "DELETE"`, hiển thị `user_account_preserved`) + ẩn nút Demo khi chạy Live.
- [ ] **P2 Business Chi tiết:** Hoàn thiện `PATCH /requests/{id}`, `messages`/`clarifications`/`tasks`/`analysis`/`propose-workflows`/`verification`, màn danh sách `GET /workflow-runs`, `node_runs` động, SSE reconnect khi gặp `ping`, `POST /connectors/github/installations` & `reconcile`, `POST /memory/items` & `promote`, lọc `audit-logs` bằng UUID thật, join `/agents` với `/metrics/agents`.
