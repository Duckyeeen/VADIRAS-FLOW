# Tài Liệu Bàn Giao Frontend & Ảnh Hưởng UI/UX (Business / Customer / Personal)

> **Nhánh hiện tại:** `feat/backend-platform-v1`  
> **Trạng thái kiểm thử Backend:** Đã chạy toàn bộ bộ kiểm thử `py -3.11 -m pytest -q` sau chỉnh sửa cuối cùng — `89 passed` (0 failed, 0 errors), bao gồm toàn bộ bài test nền, kiểm thử cô lập bảo mật (`Customer`, `ProjectScope`, `Personal`), kiểm thử xác minh email, backfill idempotent và SQLite Alembic `upgrade head -> downgrade base -> upgrade head` (`0001`–`0011`).

---

## 1. Tóm tắt thay đổi kiến trúc & ảnh hưởng trực tiếp tới UI/UX

Bản cập nhật này hoàn thiện 3 chế độ sử dụng tách biệt hoàn toàn về phiên xác thực, dữ liệu và quyền hạn trên cùng nền tảng VADIRAS-FLOW:

1. **Ba phạm vi JWT Access Token (`scope`):**
   - `enterprise`: Đăng nhập doanh nghiệp theo `organization_slug` (`POST /api/v1/auth/login`), dùng cho nhân viên (`EMPLOYEE`) và liên hệ khách hàng gắn tổ chức cũ (`CUSTOMER_CONTACT`).
   - `user`: Đăng nhập cấp tài khoản độc lập không cần tổ chức (`POST /api/v1/auth/account/login`) hoặc đăng ký qua `POST /api/v1/auth/account/register`. Dùng để xác minh email, đổi email, đặt lại mật khẩu, xem hộp thông báo lời mời dự án (`/api/v1/customer/invitations`), làm việc trong không gian dự án khách hàng (`/api/v1/customer/projects/...`) và gọi `GET /api/v1/auth/contexts` + `POST /api/v1/auth/contexts/switch`.
   - `personal`: Đăng nhập không gian cá nhân (`POST /api/v1/auth/personal/login`) hoặc chuyển ngữ cảnh sang `"personal"`. Có `PersonalWorkspace` riêng (`PERSONAL_PRIVATE`), tách biệt 100% khỏi doanh nghiệp và dự án.
   > **Lưu ý:** Các endpoint dùng `get_current_user` (`/auth/email-verification/send`, `/auth/email-verification/resend`, `/auth/account/email`, `/auth/password/change`, `/auth/contexts`, `/auth/contexts/switch`, `/customer/invitations...`, `/customer/projects...`) chấp nhận **cả 3 scope** `enterprise`, `personal`, `user` để người dùng đang đăng nhập luôn thao tác được tài khoản và chuyển ngữ cảnh.

2. **Tác động UI/UX bắt buộc (Breaking Changes & Luồng mới):**
   - **Tách luồng Đăng nhập / Đăng ký:** Màn hình Login không còn chỉ bắt buộc 1 form duy nhất có `organization_slug`. Cần hỗ trợ 3 tab/luồng: **(1) Tài khoản Cá nhân / Khách hàng (Email + Mật khẩu)**, **(2) Doanh nghiệp (Email + Mật khẩu + Mã tổ chức `organization_slug`)**, và **Đăng ký tự phục vụ** (`/auth/personal/register` cho Personal, `/auth/account/register` cho Customer/User độc lập).
   - **Cổng chặn xác minh email (`email_verified`):**
     - Tài khoản mới đăng ký (Personal hoặc Account) nhận `202 Accepted` với phản hồi trung tính (`GenericAcceptedOut`), chưa mở được các tính năng nghiệp vụ Personal (`403 EMAIL_VERIFICATION_REQUIRED`) và chưa hiển thị lời mời Customer (`verification_required: true`).
     - UI phải có màn hình **Verify Email** (`/verify-email?token=...` hoặc nhập token thủ công) và banner nhắc **Gửi lại email xác minh** (`/auth/email-verification/resend`).
     - Khi chạy Backend qua **Docker Compose** cục bộ, toàn bộ email xác minh và đặt lại mật khẩu sẽ được gửi vào **Mailpit Web UI** tại `http://localhost:8025`.
   - **Bộ chuyển đổi ngữ cảnh (Context Switcher):**
     - Ngay sau đăng nhập hoặc trên thanh Header, gọi `GET /api/v1/auth/contexts` để hiển thị danh sách ngữ cảnh thực tế user sở hữu (`personal_workspace`, `organizations[]`, `customer_projects[]`).
     - Chuyển giữa Personal <-> Enterprise <-> Customer Account qua `POST /api/v1/auth/contexts/switch` và thay thế cặp `access_token` / `refresh_token` tương ứng.
     - Đối với `customer_projects[]`, Customer dùng token `user` (hoặc token hiện tại) và chọn trực tiếp dự án đang `ACTIVE` trong UI để gọi tuyến `/api/v1/customer/projects/{project_id}/...`.
   - **Nâng cấp Customer Portal (Breaking Change nếu `LEGACY_CUSTOMER_REF_FALLBACK_ENABLED=false`):**
     - Tuyến cũ `/api/v1/requests` cho `CUSTOMER_CONTACT` sẽ trả `403 LEGACY_CUSTOMER_ENDPOINT_DISABLED` khi tắt fallback. Frontend **bắt buộc** chuyển toàn bộ Customer Portal sang bộ API `/api/v1/customer/projects/{project_id}/requests...` và truyền tường minh `project_id`.
     - Customer chỉ nhìn thấy các `Request` nằm trong đúng `project_id` mình đang là `ProjectMember` ở trạng thái `ACTIVE` và `Project.status == ACTIVE`, chỉ thấy tin nhắn/bằng chứng `CUSTOMER_VISIBLE`, và **không được** truyền `organization_id`, `customer_account_ref` hay `project_id` giả mạo trong body.
   - **Quản trị Dự án & Lời mời phía Business:**
     - Nhân sự doanh nghiệp có quyền (`projects:read`, `projects:manage`, `project_invitations:manage`, `project_members:manage` — mặc định có ở `admin` và `department_manager`) có thêm cụm màn hình quản lý `Customer Project`, gửi/thu hồi lời mời theo email (`ACTIVE` <-> `CLOSED` -> `ARCHIVED`), và gỡ `ProjectMember`.
   - **Không gian Personal độc lập:**
     - Toàn bộ nghiệp vụ Personal đi qua prefix `/api/v1/personal/...`: Requests, Tasks, Messages, Workflows (lọc sẵn node an toàn qua `/personal/workflows/node-types`, chặn `CONNECTOR_ACTION` tổ chức), Runtime Runs + SSE realtime, AI Analyze + Propose Workflow, Approvals, Private Memory Search, Activity History, Export JSON & Delete Workspace (lưu trữ 30 ngày theo `personal_deletion_retention_days`, bảo toàn tài khoản `User` nếu vẫn còn `Membership` hoặc `ProjectMember`).

---

## 2. Yêu cầu thay đổi & xây dựng mới theo từng màn hình UI/UX

| Khu vực / Màn hình | Loại thay đổi | Mô tả yêu cầu UI/UX chi tiết |
| :--- | :--- | :--- |
| **Auth — Đăng nhập & Đăng ký** | Sửa + Mới | Hỗ trợ đăng nhập không cần `organization_slug` (`/auth/personal/login`, `/auth/account/login`) song song với đăng nhập doanh nghiệp (`/auth/login`). Form đăng ký dùng `POST /auth/personal/register` hoặc `POST /auth/account/register`; luôn hiển thị thông báo trung tính sau `202 Accepted` ("Nếu email hợp lệ, liên kết xác minh đã được gửi...") — không báo email đã tồn tại. |
| **Auth — Xác minh Email & Đổi Email** | Mới | Trang `/verify-email` nhận `token` gọi `POST /auth/email-verification/verify`. Banner trên Header khi `email_verified === false` có nút **"Gửi lại email xác minh"** (`POST /auth/email-verification/resend`). Trong Cài đặt tài khoản có form Đổi Email (`PATCH /auth/account/email` + nhập `current_password`), sau khi đổi thành công UI phải tự động đưa trạng thái về chưa xác minh (`email_verified: false`) và yêu cầu xác minh lại email mới. |
| **Auth — Quên & Đổi Mật khẩu** | Mới | Quên mật khẩu: bước 1 `POST /auth/password-reset/request` (luôn báo trung tính `202 Accepted`), bước 2 `POST /auth/password-reset/confirm` (mật khẩu mới tối thiểu 12 ký tự). Đổi mật khẩu khi đang đăng nhập: `POST /auth/password/change` — **sau khi `200 OK`, Frontend phải xóa toàn bộ token cục bộ và buộc đăng nhập lại** vì backend đã thu hồi tất cả refresh session. |
| **Global — Context Switcher** | Mới | Modal/Dropdown trên thanh Topbar gọi `GET /api/v1/auth/contexts`. Nhóm hiển thị: **(1) Không gian cá nhân** (`personal_workspace`), **(2) Tổ chức doanh nghiệp** (`organizations[]`), **(3) Dự án khách hàng** (`customer_projects[]`). Khi chọn Personal hoặc Enterprise, gọi `POST /auth/contexts/switch` để nhận cặp token mới. Khi chọn 1 Customer Project, điều hướng tới `/customer/projects/{project_id}`. |
| **Business — Quản lý Dự án (`/business/projects`)** | Mới | Danh sách dự án lọc theo `status`, `customer_account_ref`. Form tạo dự án (`code`, `name`, `description`, `customer_account_ref`). Lưu ý: trường `customer_account_ref` sau khi tạo sẽ **không sửa được nếu dự án đã phát sinh Request** (`409 CUSTOMER_REF_IMMUTABLE`). Dự án loại `INTERNAL_QUARANTINE` (tạo do backfill) không cho phép sửa/đóng/lưu trữ (`409 PROJECT_UNAVAILABLE`), UI nên gắn nhãn `Cách ly nội bộ` và khóa nút hành động. Hỗ trợ nút **Đóng dự án** (`/close`) và **Lưu trữ** (`/archive`). |
| **Business — Lời mời & Thành viên Dự án** | Mới | Tab **Invitations**: tạo/gia hạn lời mời qua `invited_email`, `role` (`CUSTOMER_ADMIN`, `CUSTOMER_MEMBER`, `CUSTOMER_VIEWER`), `expires_in_hours` (1–2160h); xem trạng thái (`pending`, `accepted`, `declined`, `revoked`, `expired` + `seen_at`) và nút **Thu hồi** (`/revoke`). Tab **Members**: xem danh sách `ProjectMember` và nút **Gỡ thành viên** (`DELETE`). |
| **Business — Tiếp nhận Yêu cầu** | Cập nhật nhỏ | Khi nhân viên tạo `POST /api/v1/requests`, cho phép chọn `project_id` trong danh sách dự án `ACTIVE` của doanh nghiệp để gắn request vào đúng Customer Project (nếu không chọn, backend tự gắn theo rule nội bộ/mặc định). |
| **Customer — Hộp Thông báo Lời mời** | Mới | Trang/Dropdown thông báo gọi `GET /api/v1/customer/invitations`. Nếu `verification_required === true`, hiển thị nút **"Xác minh email để xem lời mời"** (không hiện danh sách). Với từng lời mời `pending`: tự động hoặc khi mở chi tiết gọi `/seen`; có nút **Chấp nhận** (`/accept`) -> thêm vào danh sách dự án & mở Context, và **Từ chối** (`/decline`). |
| **Customer — Project Workspace** | Thay thế cũ | Màn hình cổng khách hàng mới chạy theo ngữ cảnh dự án đã chọn: liệt kê yêu cầu (`/customer/projects/{project_id}/requests`), tạo yêu cầu mới (gửi kèm `Idempotency-Key`), xem chi tiết, bình luận công khai (`/messages`), trả lời bổ sung thông tin (`/clarifications`), xem kết quả xác minh (`/verification` — chỉ hiện bằng chứng `CUSTOMER_VISIBLE`). Nếu dự án vừa bị Business đóng/lưu trữ hoặc Customer bị gỡ quyền, API sẽ trả `404 NOT_FOUND` -> UI hiển thị trạng thái *"Dự án không còn khả dụng hoặc bạn đã bị thu hồi quyền truy cập"* và quay về danh sách dự án/lời mời. |
| **Personal — Không gian Cá nhân** | Mới hoàn toàn | Toàn bộ module chạy độc lập tại `/personal/...`: Dashboard + Cài đặt tên/settings (`/personal/workspace`), Quản lý Requests/Tasks/Messages cá nhân, Workflow Studio (gọi `/personal/workflows/node-types` để ẩn node `CONNECTOR_ACTION` khỏi bảng kéo thả, validate 7 tầng trước khi tạo/publish), Runtime Monitor dùng **SSE** (`/personal/workflow-runs/{run_id}/events`) + nút Tạm dừng / Tiếp tục / Hủy, AI Assistant (`Analyze` + `Propose Workflow` + `Search Memory`), Hộp phê duyệt hành động rủi ro (`/personal/approvals`), Lịch sử hoạt động (`/personal/history`), Xuất dữ liệu JSON (`/personal/privacy/export`) và Đóng/Xóa không gian (`/personal/privacy/delete-request` với hộp nhập xác nhận gõ đúng chữ `DELETE`). |

---

## 3. Hợp đồng API chi tiết (Frontend Reference)

> Tất cả payload đầu vào kế thừa `ContractModel` (`extra="forbid"`): **tuyệt đối không gửi thừa trường lạ** không có trong schema, nếu không FastAPI sẽ trả `422 Unprocessable Entity`.

### 3.1. Nhóm Xác thực Tài khoản, Email, Mật khẩu & Chuyển Ngữ cảnh

| Method & Path | Auth Scope | Body / Query chính | Response / HTTP Status |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/auth/account/register` | Public | `{ full_name, email, password (min 12) }` | `202` `GenericAcceptedOut` (`{ accepted, message }`) |
| `POST /api/v1/auth/account/login` | Public | `{ email, password }` | `200` `TokenResponse` (`scope="user"`) |
| `POST /api/v1/auth/account/refresh` | Public | `{ refresh_token }` | `200` `TokenResponse` (xoay vòng token) |
| `POST /api/v1/auth/account/logout` | Public | `{ refresh_token }` | `204 No Content` |
| `POST /api/v1/auth/email-verification/send`<br>`POST /api/v1/auth/email-verification/resend` | `enterprise` / `personal` / `user` | *(Không body)* | `200` `EmailVerificationStatusOut` (`user_id, email, email_verified, email_verified_at, message`) |
| `POST /api/v1/auth/email-verification/verify` | Public | `{ token (16..512 chars) }` | `200` `EmailVerificationStatusOut` |
| `PATCH /api/v1/auth/account/email` | `enterprise` / `personal` / `user` | `{ new_email, current_password }` | `200` `EmailVerificationStatusOut` (`email_verified=false`) |
| `POST /api/v1/auth/password-reset/request` | Public | `{ email }` | `202` `GenericAcceptedOut` |
| `POST /api/v1/auth/password-reset/confirm` | Public | `{ token, new_password (min 12) }` | `200` `GenericAcceptedOut` (thu hồi mọi phiên cũ) |
| `POST /api/v1/auth/password/change` | `enterprise` / `personal` / `user` | `{ current_password, new_password (min 12) }` | `200` `GenericAcceptedOut` (thu hồi mọi phiên cũ) |
| `GET /api/v1/auth/contexts` | `enterprise` / `personal` / `user` | *(Không)* | `200` `UserContextsOut` |
| `POST /api/v1/auth/contexts/switch` | `enterprise` / `personal` / `user` | `{ target_scope: "personal" \| "enterprise" \| "user", organization_slug?: string \| null }` | `200` `TokenResponse` |

**Mẫu `GET /api/v1/auth/contexts` (`UserContextsOut`):**
```json
{
  "user_id": "uuid",
  "email": "user@example.com",
  "full_name": "Nguyễn Văn A",
  "email_verified": true,
  "email_verified_at": "2026-12-02T10:00:00Z",
  "active_scope": "user",
  "personal_workspace": { "workspace_id": "uuid", "name": "Không gian của Nguyễn Văn A" },
  "organizations": [
    {
      "organization_id": "uuid",
      "organization_slug": "acme-corp",
      "organization_name": "ACME Corp",
      "membership_id": "uuid",
      "user_kind": "EMPLOYEE",
      "roles": ["admin"]
    }
  ],
  "customer_projects": [
    {
      "project_id": "uuid",
      "project_code": "PRJ-ACME-01",
      "project_name": "Triển khai VADIRAS Q4",
      "organization_id": "uuid",
      "organization_name": "ACME Corp",
      "project_role": "CUSTOMER_MEMBER"
    }
  ]
}
```

### 3.2. Nhóm Quản lý Dự án & Lời mời phía Business (`scope="enterprise"`)

| Method & Path | Quyền RBAC | Body / Query | Response |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/business/projects` | `projects:read` hoặc `projects:manage` | `page, page_size, status?, customer_account_ref?` | `200` `ProjectListResponse` |
| `POST /api/v1/business/projects` | `projects:manage` | `{ code (2..64), name (2..200), description?, customer_account_ref (1..128) }` | `201` `ProjectOut` |
| `GET /api/v1/business/projects/{project_id}` | `projects:read` hoặc `projects:manage` | Path `project_id` | `200` `ProjectOut` |
| `PATCH /api/v1/business/projects/{project_id}` | `projects:manage` | `{ name?, description?, customer_account_ref? }` | `200` `ProjectOut` |
| `POST /api/v1/business/projects/{project_id}/close` | `projects:manage` | *(Không body)* | `200` `ProjectOut` (`status="CLOSED"`) |
| `POST /api/v1/business/projects/{project_id}/archive` | `projects:manage` | *(Không body)* | `200` `ProjectOut` (`status="ARCHIVED"`) |
| `GET /api/v1/business/projects/{project_id}/invitations` | `projects:read` hoặc `project_invitations:manage` | `page, page_size, status?` | `200` `InvitationListResponse` |
| `POST /api/v1/business/projects/{project_id}/invitations` | `project_invitations:manage` | `{ invited_email, role?: "CUSTOMER_ADMIN" \| "CUSTOMER_MEMBER" \| "CUSTOMER_VIEWER", expires_in_hours?: 168 }` | `201` `ProjectInvitationOut` |
| `POST /api/v1/business/projects/{project_id}/invitations/{invitation_id}/revoke` | `project_invitations:manage` | *(Không body)* | `200` `ProjectInvitationOut` (`status="REVOKED"`) |
| `GET /api/v1/business/projects/{project_id}/members` | `projects:read` hoặc `project_members:manage` | `page, page_size, status?` | `200` `ProjectMemberListResponse` |
| `DELETE /api/v1/business/projects/{project_id}/members/{member_id}` | `project_members:manage` | *(Không body)* | `200` `ProjectMemberOut` (`status="REMOVED"`) |

> **Cập nhật nhỏ ở `POST /api/v1/requests`:** Payload `CreateRequestIn` có thêm trường tùy chọn `project_id: str | None` (UUID 36 ký tự) để nhân viên tạo yêu cầu gắn trực tiếp vào dự án khách hàng tương ứng.

### 3.3. Nhóm Thông báo Lời mời & Không gian Dự án Customer (`scope="user"` hoặc `"enterprise"`/`"personal"`)

| Method & Path | Điều kiện bắt buộc | Body / Query / Header | Response |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/customer/invitations` | Đã đăng nhập (`get_current_user`) | *(Không)* | `200` `CustomerNotificationListResponse` (`email_verified, verification_required, items[]`) |
| `POST /api/v1/customer/invitations/{invitation_id}/seen` | Email đã xác minh khớp `invited_email` | *(Không body)* | `200` `CustomerInvitationActionOut` |
| `POST /api/v1/customer/invitations/{invitation_id}/accept` | Email đã xác minh khớp `invited_email` | *(Không body)* | `200` `CustomerInvitationActionOut` (trả kèm `project_member_id`) |
| `POST /api/v1/customer/invitations/{invitation_id}/decline` | Email đã xác minh khớp `invited_email` | *(Không body)* | `200` `CustomerInvitationActionOut` |
| `GET /api/v1/customer/projects` | Đã đăng nhập | *(Không)* | `200` `CustomerProjectListResponse` (dự án `ACTIVE` mà user là member `ACTIVE`) |
| `GET /api/v1/customer/projects/{project_id}/requests` | `ProjectScope` (`ACTIVE` member + `ACTIVE` project) | `page, page_size, status?, request_type?` | `200` `RequestListResponse` |
| `POST /api/v1/customer/projects/{project_id}/requests` | `ProjectScope` | Header `Idempotency-Key?`; Body `{ title, description, request_type?, priority?, impact?, urgency?, due_at?, metadata? }` | `201` (mới) / `200` (replay) `RequestCustomerOut` |
| `GET /api/v1/customer/projects/{project_id}/requests/{request_id}` | `ProjectScope` | Path `request_id` | `200` `RequestCustomerOut` |
| `POST /api/v1/customer/projects/{project_id}/requests/{request_id}/messages` | `ProjectScope` | `{ body }` (ép buộc `CUSTOMER_VISIBLE`) | `201` `RequestMessageOut` |
| `POST /api/v1/customer/projects/{project_id}/requests/{request_id}/clarifications` | `ProjectScope` | `{ answer }` | `200` `RequestCustomerOut` |
| `GET /api/v1/customer/projects/{project_id}/requests/{request_id}/verification` | `ProjectScope` | Path `request_id` | `200` `RequestVerificationResponse` |

### 3.4. Nhóm Không gian Cá nhân Personal (9 phân nhóm API)

1. **Personal Auth & Workspace:**
   - `POST /api/v1/auth/personal/register` (`202` `GenericAcceptedOut`) — `{ full_name, email, password }`
   - `POST /api/v1/auth/personal/login` (`200` `TokenResponse`, `scope="personal"`) — `{ email, password }`
   - `POST /api/v1/auth/personal/refresh` (`200` `TokenResponse`) — `{ refresh_token }`
   - `POST /api/v1/auth/personal/logout` (`204`) — `{ refresh_token }`
   - `POST /api/v1/auth/personal/logout-all` (`204`, cần token `personal`)
   - `GET /api/v1/personal/me` (`200` `PersonalMeOut`) — cho phép đọc kể cả trước khi xác minh email để UI biết `email_verified`
   - `PATCH /api/v1/personal/workspace` (`200` `PersonalMeOut`) — `{ full_name?, workspace_name?, settings? }`
2. **Requests, Messages & Tasks** *(yêu cầu `email_verified == true` -> `require_verified_personal_actor`)*:
   - `POST /api/v1/personal/requests` (`201`/`200` theo `Idempotency-Key`), `GET /api/v1/personal/requests` (`page, page_size, status?`), `GET/PATCH/DELETE /api/v1/personal/requests/{request_id}`
   - `POST /api/v1/personal/requests/{request_id}/messages` (`{ body }`)
   - `POST /api/v1/personal/requests/{request_id}/tasks`, `GET /api/v1/personal/tasks` (`page, page_size, status?, request_id?`)
   - `POST /api/v1/personal/tasks/{task_id}/claim`, `/complete` (`{ completion_note, evidence? }`), `/block` (`{ blocked_reason }`)
3. **Workflows & Runtime + SSE:**
   - `GET /api/v1/personal/workflows/node-types` -> `NodeRegistryResponse` (danh sách `node_types[]` với khóa `type`, không bao gồm `CONNECTOR_ACTION`)
   - `POST /api/v1/personal/workflows/validate` -> `WorkflowValidationReport`
   - `POST /api/v1/personal/workflows` (`201`), `GET /api/v1/personal/workflows` (`page, page_size`)
   - `POST /api/v1/personal/workflows/{workflow_id}/versions` (`201`), `POST .../versions/{version_id}/publish` (`200`)
   - `POST /api/v1/personal/workflow-runs` (Header `Idempotency-Key?`, Body `{ request_id, workflow_version_id, trigger_input?, idempotency_key? }`, trả `201` hoặc `200` nếu replay `idempotent_replay: true`)
   - `GET /api/v1/personal/workflow-runs`, `GET /api/v1/personal/workflow-runs/{run_id}`, `POST .../pause|resume|cancel` (`{ reason? }`)
   - `GET /api/v1/personal/workflow-runs/{run_id}/events?once=false` (`text/event-stream` SSE; truyền `?once=true` để lấy snapshot 1 lần)
4. **AI, Governance & Memory:**
   - `POST /api/v1/personal/requests/{request_id}/analyze` -> `PersonalAnalyzeRequestOut`
   - `POST /api/v1/personal/workflows/propose` (`{ request_id, goal? }`) -> `PersonalProposeWorkflowOut`
   - `GET /api/v1/personal/approvals` (`page, page_size, status?`), `POST /api/v1/personal/approvals/{approval_id}/decide` (`{ decision: "APPROVED" | "REJECTED", rationale?, expected_parameter_hash? }`)
   - `POST /api/v1/personal/memory`, `GET /api/v1/personal/memory/search?q=...&top_k=5`
5. **History & Privacy:**
   - `GET /api/v1/personal/history` (`page, page_size`) -> `PersonalHistoryResponse`
   - `POST /api/v1/personal/privacy/export` (`201` `PersonalDataExportOut`), `GET /api/v1/personal/privacy/exports/{export_id}`
   - `POST /api/v1/personal/privacy/delete-request` (`{ confirm_phrase: "DELETE" }`) -> `PersonalDeleteRequestOut` (`workspace_deactivated, user_account_preserved, deletion_requested_at, scheduled_purge_at, message`)

**Lưu ý cấu trúc đồ thị `WorkflowGraphSpec` cho Personal Workflow Builder (`validate` / `create` / `create version`):**
- Schema dùng `workflow_id`, `version` (`>=1`), `name`, `domain_pack` (mặc định `"personal_core"`), `request_type`, `nodes[]`, `edges[]` (cấm trường lạ như `schema_version`, `metadata`).
- Node `TRIGGER` dùng `"config": { "source": "manual" | "api" | "webhook" | "schedule" }` (chữ thường).
- Nếu đồ thị chứa `HUMAN_TASK` (`config: { department_code, title }`), bắt buộc phải nối qua node `VERIFICATION` (có non-empty `postconditions` và `evidence_sources`) trước khi tới `END` (`config: { expected_outcome: "VERIFIED" | "PARTIALLY_VERIFIED" }`) để qua kiểm định 7 tầng.

---

## 4. Bảng mã lỗi chuẩn hóa & Hướng dẫn xử lý UI/UX

Cấu trúc lỗi thống nhất từ Backend: `{ "error": { "code": "...", "message": "...", "details": [...], "correlation_id": "..." } }`.

| HTTP | `error.code` | Ý nghĩa nghiệp vụ | Hành động UI/UX bắt buộc |
| :---: | :--- | :--- | :--- |
| `401` | `MISSING_TOKEN`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `ACTOR_INACTIVE` | Thiếu thẻ, thẻ sai/hết hạn hoặc tài khoản/workspace đã bị khóa | Thử `refresh` token đúng theo `scope` hiện tại; nếu thất bại thì xóa phiên và đẩy về trang Login đúng scope. |
| `401` | `INVALID_TOKEN_SCOPE`, `INVALID_TOKEN_TYPE` | Dùng nhầm token giữa `enterprise`/`personal`/`user` hoặc nhầm `refresh` làm `access` | Tách biệt nơi lưu token theo scope hoặc điều hướng user chuyển đúng context qua `/auth/contexts/switch`. |
| `401` | `INVALID_CREDENTIALS`, `INVALID_REFRESH_TOKEN`, `REFRESH_TOKEN_REUSED`, `REFRESH_TOKEN_EXPIRED` | Sai mật khẩu hoặc refresh token không hợp lệ / bị dùng lại (revoke chain) | Báo lỗi đăng nhập; với `REFRESH_TOKEN_REUSED` phải đăng xuất ngay lập tức vì nghi ngờ lộ phiên. |
| `400/409` | `EMAIL_VERIFICATION_TOKEN_INVALID`, `..._USED` (`409`), `..._EXPIRED` (`400`), `PASSWORD_RESET_TOKEN_INVALID`, `..._USED` (`409`), `..._EXPIRED` (`400`) | Token xác minh email hoặc đặt lại mật khẩu sai, đã dùng hoặc hết hạn | Hiển thị màn hình thông báo link hết hạn và nút **"Gửi lại liên kết mới"** (hoặc yêu cầu reset lại). |
| `409` | `EMAIL_UNCHANGED`, `EMAIL_UNAVAILABLE` | Đổi email trùng email cũ hoặc email đã thuộc tài khoản khác | Hiển thị lỗi ngay dưới ô `new_email`. |
| `429` | `EMAIL_VERIFICATION_RATE_LIMITED` | Bấm gửi lại email xác minh quá nhanh | Khóa tạm nút Gửi lại kèm bộ đếm ngược cooldown. |
| `403` | `EMAIL_VERIFICATION_REQUIRED` | Tài khoản Personal chưa xác minh email cố thao tác nghiệp vụ `/personal/requests...` | Chuyển tới banner/màn hình xác minh email kèm nút gửi lại mail. |
| `403` | `CONTEXT_NOT_AVAILABLE` | Cố chuyển sang tổ chức hoặc không gian Personal không tồn tại / đã bị vô hiệu hóa | Gọi lại `GET /api/v1/auth/contexts` để đồng bộ danh sách context mới nhất. |
| `403` | `PERMISSION_DENIED`, `INTERNAL_ONLY_RESOURCE` | Nhân sự thiếu quyền (`projects:manage`, ...) hoặc Customer gọi endpoint nội bộ | Ẩn nút chức năng theo `roles`/quyền và hiện trang `403 Không có quyền`. |
| `403` | `LEGACY_CUSTOMER_ENDPOINT_DISABLED` | Customer gọi `/api/v1/requests` cũ thay vì `/api/v1/customer/projects/{project_id}/requests` | Chuyển hướng sang route Customer Project Workspace mới. |
| `403` | `PERSONAL_NODE_FORBIDDEN` | Đồ thị Personal chứa loại node bị cấm như `CONNECTOR_ACTION` | Chặn lưu/publish, tô đỏ node vi phạm và nhắc user gỡ bỏ node tổ chức. |
| `404` | `NOT_FOUND`, `REQUEST_NOT_FOUND` | Không tìm thấy tài nguyên, truy cập chéo tenant/user/project, project đã `CLOSED`/`ARCHIVED`, hoặc Customer bị gỡ quyền / lời mời không thuộc email đang xác minh | **Không tiết lộ nguyên nhân bảo mật chi tiết**, hiển thị trạng thái *"Tài nguyên không tồn tại hoặc không còn khả dụng"* và cung cấp nút quay về danh sách. |
| `409` | `PROJECT_UNAVAILABLE`, `CUSTOMER_REF_IMMUTABLE` | Project đã đóng/lưu trữ, thuộc loại cách ly nội bộ, hoặc sửa `customer_account_ref` khi project đã có request | Khóa form chỉnh sửa ở chế độ Read-only và giải thích trạng thái dự án. |
| `409` | `INVITATION_REVOKED`, `INVITATION_EXPIRED`, `INVITATION_ALREADY_ACCEPTED`, `INVITATION_ALREADY_DECLINED`, `INVITATION_CONFLICT`, `INVALID_INVITATION_TRANSITION` | Xung đột trạng thái lời mời dự án (đã thu hồi, hết hạn, đã phản hồi, hoặc trùng lời mời `PENDING`) | Làm mới danh sách lời mời (`GET`) để đồng bộ trạng thái thực tế. |
| `409` | `WORKFLOW_CODE_EXISTS`, `WORKFLOW_NOT_PUBLISHED`, `INVALID_RUN_STATE`, `INVALID_TASK_TRANSITION`, `APPROVAL_ALREADY_DECIDED`, `PARAMETER_HASH_MISMATCH`, `CONFIRMATION_REQUIRED` | Xung đột nghiệp vụ trong Personal Workspace (gõ sai `"DELETE"`, chạy workflow chưa publish, sai hash approval) | Nhắc user thực hiện đúng thao tác (ví dụ: phải Publish trước khi Run, gõ đúng chữ `DELETE`, tải lại approval mới nhất). |

---

## 5. Yêu cầu bảo mật phía Frontend (Bắt buộc tuân thủ)

1. **Cô lập phiên theo Context (`scope`):** Lưu trữ/gắn tag rõ ràng token hiện hành thuộc `enterprise`, `personal` hay `user`. Không bao giờ dùng token `personal` gọi API `/business/...` hay dùng token `enterprise` vào `/personal/...`. Nếu thực hiện `POST /auth/contexts/switch` hoặc `POST /auth/password/change`, phải thay thế/xóa sạch cache dữ liệu (React Query / Redux / SWR) của ngữ cảnh trước đó để tránh rò rỉ hiển thị dữ liệu chéo workspace.
2. **Không chống chế bằng client-side trust:** Mọi lời gọi `/customer/projects/{project_id}/requests` không được phép đính kèm `organization_id`, `customer_account_ref`, `user_id` hay `personal_workspace_id` trong body — toàn bộ payload đã bật `extra="forbid"`.
3. **Bảo vệ One-Time Tokens:** Không đẩy raw verification token hoặc password reset token từ URL query (`?token=...`) vào Google Analytics, Sentry breadcrumb, `console.log` hay `localStorage` dài hạn; xóa query token khỏi thanh địa chỉ (`window.history.replaceState`) ngay sau khi gọi API verify/reset.
4. **Anti-Enumeration trên Auth UX:** Giữ nguyên trải nghiệm thông báo trung tính sau `register` và `password-reset/request` (`202 Accepted`), không hiển thị hint *"Email này chưa đăng ký"* hoặc *"Email đã tồn tại"*.
5. **Chống bấm đúp tạo trùng (Idempotency):** Luôn sinh UUID cho header `Idempotency-Key` ở mọi thao tác tạo yêu cầu (`POST /customer/projects/{project_id}/requests`, `POST /personal/requests`) và khởi chạy quy trình (`POST /personal/workflow-runs`).
6. **Xác nhận xóa Personal Workspace rõ ràng:** Trên dialog Xóa không gian Personal, ghi rõ cho người dùng biết: dữ liệu Personal sẽ ngừng truy cập ngay lập tức và dự kiến xóa vĩnh viễn sau **30 ngày**, nhưng **tài khoản `User` vẫn được giữ lại nếu còn tham gia Doanh nghiệp hoặc Dự án khách hàng (`user_account_preserved: true`)**; trước khi xóa nên gợi ý bấm **"Xuất dữ liệu (JSON)"** trước.

---

## 6. Checklist triển khai & kiểm thử E2E cho Frontend Dev

- [ ] Cấu hình API client đọc phân biệt `scope` (`enterprise` / `personal` / `user`) và xử lý refresh token + fallback đăng xuất khi gặp `REFRESH_TOKEN_REUSED` / `TOKEN_EXPIRED`.
- [ ] Hoàn thiện cụm màn hình Auth mở rộng: Register Personal, Register Account, Verify Email (`/verify-email`), Resend Email Verification, Change Email (tự chuyển UI về chưa xác minh), Forgot/Reset Password, Change Password (ép re-login).
- [ ] Xây dựng `ContextSwitcher` kết nối `GET /api/v1/auth/contexts` & `POST /api/v1/auth/contexts/switch`, xóa sạch client state cache mỗi khi đổi scope.
- [ ] Xây dựng Business Console: CRUD `/business/projects`, Close/Archive Project, Invitations (tạo/gia hạn/thu hồi), Members (danh sách/gỡ), và dropdown chọn `project_id` khi nhân viên tạo Request.
- [ ] Nâng cấp Customer Portal: Hộp thông báo lời mời (`/customer/invitations` kèm gate `verification_required`), Accept/Decline/Seen, chuyển toàn bộ workspace requests/messages/clarifications/verification sang `/customer/projects/{project_id}/...`, xử lý `404` khi project đóng hoặc bị gỡ quyền.
- [ ] Xây dựng Personal Workspace (9 nhóm): Profile/Settings, Requests/Tasks/Messages, Workflow Studio lọc node từ `/personal/workflows/node-types` (không có `CONNECTOR_ACTION`), Runtime & SSE progress viewer (`/events`), AI Analyze + Propose + Memory Search, Approvals, History, Data Export & Delete (`confirm_phrase: "DELETE"`).

**Tài liệu kỹ thuật tham chiếu thêm trong repo:**
- Đặc tả Business & Customer: [BACKEND_BUSINESS_CUSTOMER_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_BUSINESS_CUSTOMER_SCENARIO.md)
- Đặc tả Personal User: [BACKEND_PERSONAL_USER_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_PERSONAL_USER_SCENARIO.md)
- Phân tích 27 Use Case toàn nền tảng: [PLATFORM_USE_CASE_ANALYSIS.md](file:///c:/GitHub/VADIRAS-FLOW/docs/PLATFORM_USE_CASE_ANALYSIS.md)
- Kế hoạch triển khai Business/Customer: [BACKEND_BUSINESS_CUSTOMER_IMPLEMENTATION_PLAN.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_BUSINESS_CUSTOMER_IMPLEMENTATION_PLAN.md)
- Kế hoạch triển khai Personal User: [BACKEND_PERSONAL_USER_IMPLEMENTATION_PLAN.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_PERSONAL_USER_IMPLEMENTATION_PLAN.md)
