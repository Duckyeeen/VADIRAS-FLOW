# KẾ HOẠCH TRIỂN KHAI LUỒNG BUSINESS / CUSTOMER THEO PROJECT
*(Đối chiếu [BACKEND_BUSINESS_CUSTOMER_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_BUSINESS_CUSTOMER_SCENARIO.md) với mã nguồn nhánh `feat/backend-platform-v1`)*

> **Phiên bản tài liệu:** 1.0 (Kết quả kiểm toán Giai đoạn 0 & Kế hoạch triển khai chi tiết trước khi sửa mã nguồn)  
> **Cơ sở tham chiếu:** [BACKEND_BUSINESS_CUSTOMER_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_BUSINESS_CUSTOMER_SCENARIO.md), [PLATFORM_USE_CASE_ANALYSIS.md](file:///c:/GitHub/VADIRAS-FLOW/docs/PLATFORM_USE_CASE_ANALYSIS.md), [BACKEND_IMPLEMENTATION_PLAN.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_IMPLEMENTATION_PLAN.md)  
> **Trạng thái kiểm thử nền trước khi triển khai:** `py -3.11 -m pytest -q` đạt **82/82 test pass** (181.50s).

---

## 1. Tóm tắt Kiểm toán Hiện trạng Backend (Giai đoạn 0 — Audit Findings)

### 1.1 Kết luận kiểm toán tổng thể

Sau khi rà soát toàn bộ các phân hệ trong `app/modules/`, các bản nâng cấp CSDL `alembic/versions/0001..0008`, dữ liệu mẫu `data/seeds/demo_seed.py` và bộ kiểm thử `tests/`:

> **Kết luận: 0/6 giai đoạn trong `BACKEND_BUSINESS_CUSTOMER_SCENARIO.md` đã được triển khai trên nhánh `feat/backend-platform-v1` (và cũng chưa có trên `origin/dev`).**

### 1.2 Bảng đối chiếu chi tiết theo từng Giai đoạn & Tệp mã nguồn

| Giai đoạn theo kịch bản | Thành phần cần có | Thực trạng hiện tại trong mã nguồn | Khoảng trống cần xử lý |
|---|---|---|---|
| **1. Xác minh email** | `users.email_verified_at`, bảng token xác minh (lưu hash, 1 lần, có hạn), API gửi/xác minh/gửi lại, reset khi đổi email | [identity/models.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/identity/models.py#L55-L64) chỉ có `email`, `full_name`, `password_hash`, `is_active`. Không có `email_verified_at`, không có bảng token hay route xác minh. | Thêm `email_verified_at`, bảng `email_verification_tokens`, dịch vụ `EmailSender` và 3 API xác minh. |
| **2. Project & Backfill** | `Project`, `ProjectMember`, `ProjectInvitation`, `requests.project_id`, script thống kê & backfill | [requests/models.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/requests/models.py#L104-L192) chưa có `project_id`; [0002_request_domain.py](file:///c:/GitHub/VADIRAS-FLOW/alembic/versions/0002_request_domain.py) chưa có bảng project; [demo_seed.py](file:///c:/GitHub/VADIRAS-FLOW/data/seeds/demo_seed.py#L128-L130) và [conftest.py](file:///c:/GitHub/VADIRAS-FLOW/tests/conftest.py#L230-L237) vẫn tạo `Membership` với `UserKind.CUSTOMER_CONTACT` + `customer_account_ref`. | Tạo các bảng Project, thêm `requests.project_id` nullable trước, viết script thống kê + backfill idempotent và project cách ly. |
| **3. Cưỡng chế project scope** | Dependency `user -> ProjectMember ACTIVE -> Project ACTIVE`, áp dụng cho request, comment, clarification, evidence, file/storage | [identity/dependencies.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/identity/dependencies.py#L27-L63) chỉ có `get_current_actor` dựa trên `Membership`. [requests/service.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/requests/service.py#L46-L77) và [verification/service.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/verification/service.py#L107-L115) vẫn kiểm tra theo `Membership` + `customer_account_ref` và trả `403`. | Tạo `get_current_user` + `get_current_project_scope(project_id)` trả `404` khi không thuộc/project đóng; áp dụng cho mọi tuyến Customer. |
| **4. Project & Invitation API** | API Business (projects, invitations, members), API Customer (notifications, accept/decline, workspace) | Chưa có phân hệ/router `projects` hoặc `invitations`. [api/v1.py](file:///c:/GitHub/VADIRAS-FLOW/app/api/v1.py#L21-L33) mới gắn 10 router cũ. | Xây dựng phân hệ `app/modules/projects/` và các tuyến Customer Project Workspace. |
| **5. Bắt buộc `project_id`** | `requests.project_id NOT NULL`, bỏ đường truy cập cũ theo `customer_account_ref` | [requests/repository.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/requests/repository.py#L115-L125) đang lọc `OR(requester_membership_id, customer_account_ref)`. | Sau khi backfill sạch và kiểm tra staging, đặt `NOT NULL` qua `batch_alter_table`, bật feature flag chuyển đổi và gỡ fallback cũ. |
| **6. Kiểm thử & Bàn giao** | Bộ test bắt buộc, API docs, hợp đồng bàn giao Frontend | [test_customer_isolation.py](file:///c:/GitHub/VADIRAS-FLOW/tests/security/test_customer_isolation.py) mới test cô lập `CUSTOMER_CONTACT` cũ qua `Membership`. | Bổ sung bộ kiểm thử tích hợp/bảo mật/cạnh tranh đầy đủ và cập nhật tài liệu API contract. |

### 1.3 Bốn phát hiện kiến trúc trọng yếu từ kiểm toán

1. **Xung đột nhánh & đánh số Alembic Migration với `origin/dev`:**
   - Nhánh hiện tại (`feat/backend-platform-v1`) đang dừng ở migration `0008_memory_and_observability`.
   - Trong khi đó, nhánh `origin/dev` đã có thêm `0009_personal_workspaces` (`app/modules/personal/`, tài liệu `docs/PERSONAL_ACCOUNT.md`) và `0010_org_dept_employee_codes` (`org_code`, `short_code`, `employee_code`).
   - **Tác động:** Nếu đặt migration mới của Business/Customer là `0009_*` trên `feat/backend-platform-v1`, khi merge với `dev` sẽ xuất hiện **2 nhánh head Alembic** hoặc trùng tên số `0009`. Cần chốt chiến lược nhánh ở mục 2 (Q1) trước khi tạo file migration.

2. **Cơ chế đăng nhập hiện tại chặn User không có `Membership`:**
   - [identity/service.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/identity/service.py#L121-L135) từ chối đăng nhập (`MEMBERSHIP_INACTIVE`) nếu user không có `Membership` hoạt động; [core/security.py](file:///c:/GitHub/VADIRAS-FLOW/app/core/security.py#L123-L147) bắt buộc token phải chứa `org_id` và `mid`.
   - Tuy nhiên, theo **Quy tắc #3** trong kịch bản: *"ProjectMember là quan hệ riêng, không tạo Membership cấp tổ chức cho Customer."*
   - **Hệ quả:** Cần tách rõ xác thực cấp **Tài khoản (`User`)** cho phép đăng nhập không cần `Membership` (phục vụ Customer thuần, người dùng mới chờ lời mời, và tái sử dụng được cho Personal) với xác thực cấp **Thành viên Tổ chức (`AuthenticatedActor`)**.

3. **Ràng buộc khóa ngoại `NOT NULL` trỏ tới `memberships.id` trên bảng yêu cầu/tin nhắn/đính kèm:**
   - Trong [requests/models.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/requests/models.py#L149-L265) và [0002_request_domain.py](file:///c:/GitHub/VADIRAS-FLOW/alembic/versions/0002_request_domain.py#L41-L129):
     - `requests.requester_membership_id` đang `nullable=False, FK -> memberships.id`
     - `request_messages.author_membership_id` đang `nullable=False, FK -> memberships.id`
     - `request_attachments.uploaded_by_membership_id` đang `nullable=False, FK -> memberships.id`
   - Khi một `ProjectMember` không có `Membership` tạo yêu cầu hoặc gửi bình luận, bắt buộc phải cho phép 3 cột `*_membership_id` nhận `NULL` và bổ sung cột tham chiếu `user_id` / `project_member_id` (kèm `requester_kind = "PROJECT_CUSTOMER"` hoặc phân biệt rõ `PROJECT_MEMBER`).

4. **Phạm vi thực tế của Tệp đính kèm / Evidence / Signed URL:**
   - Bảng `request_attachments` có trong schema nhưng **chưa có bất kỳ endpoint upload, download, signed URL hay object storage adapter nào** trong `app/modules/` (chỉ có `AttachmentMeta` ở legacy adapter [app/schemas.py](file:///c:/GitHub/VADIRAS-FLOW/app/schemas.py#L56)).
   - Đối với `verification`, các endpoint hiện có trong [verification/router.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/verification/router.py) là `/requests/{request_id}/verification` (có lọc `CUSTOMER_VISIBLE`), `/workflow-runs/{run_id}/evidence` và `/audit-logs` (chỉ nhân viên nội bộ).
   - **Kết luận phạm vi:** Endpoint upload/download/signed URL lưu trữ tệp được ghi nhận là **ngoài phạm vi MVP hiện tại**; kế hoạch sẽ thiết kế sẵn helper kiểm tra `project_id` cho tầng storage/attachment để khi triển khai file storage không bị bỏ qua scope.

---

## 2. Các Quyết định Thiết kế Giai đoạn 0 (Đề xuất & Cần xác nhận)

| Mã | Hạng mục quyết định | Phương án đề xuất (Recommended) | Phương án thay thế / Lưu ý |
|---|---|---|---|
| **Q1** | **Chiến lược nhánh & đánh số Migration** | **Phương án A (Khuyến nghị):** Đồng bộ/merge `origin/dev` (gồm `0009_personal_workspaces` & `0010_org_dept_employee_codes`) vào `feat/backend-platform-v1` trước, hoặc giữ tên migration mới bắt đầu từ `0011_email_verification` để tránh xung đột số hiệu và tận dụng ngay `app/modules/personal/`. | **Phương án B:** Làm độc lập trên `feat/backend-platform-v1` từ `0009_email_verification`, chấp nhận xử lý `alembic merge heads` khi hợp nhất với `dev`. |
| **Q2** | **Quyền RBAC quản trị Project phía Business** | Tách 4 quyền rõ ràng trong bảng `permissions` (không suy từ tên role): `projects:read`, `projects:manage` (tạo, đóng/lưu trữ), `project_invitations:manage` (mời, gia hạn, thu hồi), `project_members:manage` (xem, gỡ thành viên). Mặc định cấp cả 4 cho `admin` và `department_manager`. | Có thể gộp 1 quyền `projects:manage` nếu muốn đơn giản hơn, nhưng tách 4 quyền dễ kiểm soát ở `/auth/me` cho Frontend. |
| **Q3** | **Đăng nhập User không có `Membership` & Dual-Context** | Thêm nhóm route tài khoản cấp User (`/api/v1/auth/account/register`, `/login`, `/refresh`, `/logout`, `/me`) phát hành token loại `user_access` (`sub`, `type="user_access"`, `jti`, không có `mid`/`org_id`). Tạo dependency `get_current_user` chấp nhận **cả** Enterprise `access` token (nếu user active) và `user_access` token (tương thích luôn Personal token nếu merge `dev`). `get_current_actor` giữ nguyên chỉ nhận Enterprise token có `Membership` `EMPLOYEE` active cho API nội bộ. | Giữ `POST /api/v1/auth/login` tương thích ngược cho nhân viên doanh nghiệp; nếu user vừa có `Membership` vừa là Customer, dùng cùng 1 Bearer token (hoặc account token) gọi đúng route workspace. |
| **Q4** | **Chiến lược `requests.project_id NOT NULL` & Project cách ly** | Với dữ liệu nội bộ (`INTERNAL_TASK`, yêu cầu do `EMPLOYEE` tạo không gắn khách hàng) và dữ liệu cũ thiếu/sai `customer_account_ref`: tạo 1 `Project` cách ly cho mỗi tổ chức với `code="__INTERNAL_QUARANTINE__"`, `customer_account_ref="__INTERNAL_QUARANTINE__"`, `project_kind="INTERNAL_QUARANTINE"`, `status="ACTIVE"`, **cấm tuyệt đối** tạo `ProjectMember` hay `ProjectInvitation` cho project này. | Với request do nhân viên tạo cho một khách hàng cụ thể ở API nội bộ, cho phép truyền `project_id` hợp lệ thuộc `organization_id` hoặc mặc định vào project cách ly nội bộ nếu không gắn khách hàng. |
| **Q5** | **Email Provider cho xác minh tài khoản** | Tạo interface `EmailSender` trong `app/core/email.py`: mặc định `EMAIL_PROVIDER=console_noop` (hoặc `in_memory` trong test — tuyệt đối **không ghi raw token vào log**), hỗ trợ `smtp` qua `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`. **Không gửi email lời mời** ở phạm vi MVP. | Nếu staging chưa có SMTP, dùng `EMAIL_PROVIDER=console_noop` kèm đường dẫn xác minh nội bộ cho QA/test tự động. |
| **Q6** | **Feature Flag chuyển đổi & Rollout** | Thêm 2 cờ vào [core/config.py](file:///c:/GitHub/VADIRAS-FLOW/app/core/config.py): `customer_project_scope_enforced: bool = True` và `legacy_customer_ref_fallback_enabled: bool = False` (chỉ bật tạm trong pha chuyển tiếp Giai đoạn 2→4 nếu cần, tắt hoàn toàn ở Giai đoạn 5). | Giữ cấu hình qua biến môi trường để bật/tắt không cần sửa code khi triển khai staging. |

---

## 3. Thiết kế Cơ sở Dữ liệu & Migration Chi tiết

> **Lưu ý kỹ thuật SQLite vs PostgreSQL:** Bộ kiểm thử của repo chạy trên SQLite (`aiosqlite`) qua `alembic upgrade head`, trong khi môi trường chạy thật là PostgreSQL. Mọi thao tác `ALTER COLUMN` hoặc `DROP CONSTRAINT` trên bảng cũ **bắt buộc phải dùng `op.batch_alter_table(...)`** trong Alembic để đảm bảo chạy thông suốt trên cả hai hệ quản trị CSDL.

### 3.1 Bảng mới & Cột bổ sung (Phân hệ `identity` & `projects`)

1. **Cập nhật bảng `users`**
   - Thêm cột: `email_verified_at: DateTime(timezone=True), nullable=True`.
   - Quy tắc: Khi đổi email trên tài khoản, bắt buộc đặt `email_verified_at = None` trong cùng transaction.

2. **Bảng `email_verification_tokens`**
   - `id` (`String(36)`, PK), `user_id` (`FK -> users.id`, `ON DELETE CASCADE`, indexed).
   - `email` (`String(254)`, lưu dạng `trim().lower()` tại thời điểm phát hành để chống xác minh nhầm nếu user vừa đổi email).
   - `token_hash` (`String(64)`, unique — lưu SHA-256 của token thô ngẫu nhiên `secrets.token_urlsafe(32)`).
   - `expires_at` (`DateTime(timezone=True)`, mặc định `+24h` có thể cấu hình).
   - `used_at` (`DateTime(timezone=True)`, `nullable=True`).
   - `created_at`, `updated_at`.

3. **Bảng `user_refresh_token_sessions`** *(nếu chưa có `personal_refresh_token_sessions` hoặc tách riêng cho phiên cấp `User`)*
   - `id`, `user_id` (`FK -> users.id`, `ON DELETE CASCADE`), `jti` (unique), `token_hash` (unique), `expires_at`, `revoked_at`, `replaced_by_jti`, `created_at`, `updated_at`.

4. **Bảng `projects`**
   - `id` (`String(36)`, PK), `organization_id` (`FK -> organizations.id`, `ON DELETE CASCADE`, indexed).
   - `code` (`String(64)`, not null) — Unique `(organization_id, code)`.
   - `name` (`String(200)`, not null), `description` (`Text`, default `""`).
   - `customer_account_ref` (`String(128)`, not null, indexed) — Cố định sau khi project có ít nhất 1 `ProjectMember` (kể cả `REMOVED`).
   - `project_kind` (`String(32)`, not null, default `"CUSTOMER_PROJECT"`) — Giá trị: `CUSTOMER_PROJECT` | `INTERNAL_QUARANTINE`.
   - `status` (`String(32)`, not null, default `"ACTIVE"`, indexed) — Giá trị: `ACTIVE` | `CLOSED` | `ARCHIVED`.
   - `created_by_user_id` (`FK -> users.id`, `ON DELETE RESTRICT`), `closed_at` (`DateTime(timezone=True)`, nullable).
   - `created_at`, `updated_at`.

5. **Bảng `project_members`**
   - `id` (`String(36)`, PK), `organization_id` (`FK -> organizations.id`, `ON DELETE CASCADE`, indexed).
   - `project_id` (`FK -> projects.id`, `ON DELETE CASCADE`, indexed).
   - `user_id` (`FK -> users.id`, `ON DELETE CASCADE`, indexed).
   - `role` (`String(32)`, not null, default `"CUSTOMER_MEMBER"`) — Giá trị: `CUSTOMER_ADMIN` | `CUSTOMER_MEMBER` | `CUSTOMER_VIEWER`.
   - `status` (`String(32)`, not null, default `"ACTIVE"`, indexed) — Giá trị: `ACTIVE` | `REMOVED`.
   - `joined_at` (`DateTime(timezone=True)`, not null), `removed_at` (`DateTime(timezone=True)`, nullable).
   - `invited_by_user_id` (`FK -> users.id`, `ON DELETE SET NULL`, nullable).
   - Unique constraint: `uq_project_members_project_user(project_id, user_id)` — Đảm bảo tái kích hoạt bản ghi cũ khi mời lại, không sinh bản ghi trùng.

6. **Bảng `project_invitations`**
   - `id` (`String(36)`, PK), `organization_id` (`FK -> organizations.id`, `ON DELETE CASCADE`, indexed).
   - `project_id` (`FK -> projects.id`, `ON DELETE CASCADE`, indexed).
   - `invited_email` (`String(254)`, not null, indexed) — Bắt buộc chuẩn hóa `email.strip().lower()`, không chuẩn hóa alias Gmail.
   - `role` (`String(32)`, not null, default `"CUSTOMER_MEMBER"`).
   - `status` (`String(32)`, not null, default `"pending"`, indexed) — Đúng 5 trạng thái: `pending`, `accepted`, `declined`, `revoked`, `expired`.
   - `invited_by_user_id` (`FK -> users.id`, `ON DELETE SET NULL`, nullable).
   - `expires_at` (`DateTime(timezone=True)`, not null).
   - `seen_at` (`DateTime(timezone=True)`, nullable) — Ghi nhận khi Customer mở/đánh dấu đã xem trong Thông báo.
   - `responded_at`, `responded_by_user_id`, `revoked_at`, `revoked_by_user_id`.
   - **Unique partial index:** `uq_project_invitations_pending_email` trên `(project_id, invited_email)` với điều kiện `WHERE status = 'pending'` (hỗ trợ cả PostgreSQL và SQLite >= 3.8.0 via `sqlite_where` + `postgresql_where`).

### 3.2 Cập nhật bảng hiện có (Pha 2 nullable → Pha 5 NOT NULL)

- **`requests`:**
  - Thêm `project_id` (`String(36)`, `FK -> projects.id`, `ON DELETE RESTRICT`, indexed) — Pha 2 để `nullable=True`, Pha 5 đặt `nullable=False` (với bản ghi thuộc ngữ cảnh doanh nghiệp/dự án).
  - *Đồng bộ khi triển khai chung với Personal ([BACKEND_PERSONAL_USER_IMPLEMENTATION_PLAN.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_PERSONAL_USER_IMPLEMENTATION_PLAN.md)):* Nếu kích hoạt không gian Personal trên cùng bảng `requests`, `organization_id` và `project_id` được kiểm soát bởi `CHECK` constraint XOR thống nhất: bản ghi Business/Customer bắt buộc `(organization_id IS NOT NULL AND project_id IS NOT NULL AND personal_workspace_id IS NULL)`; bản ghi Personal bắt buộc `(personal_workspace_id IS NOT NULL AND organization_id IS NULL AND project_id IS NULL)`.
  - Thêm `requester_user_id` (`String(36)`, `FK -> users.id`, `ON DELETE RESTRICT`, indexed, nullable trong pha chuyển tiếp rồi backfill từ `memberships.user_id`).
  - Thêm `requester_project_member_id` (`String(36)`, `FK -> project_members.id`, `ON DELETE SET NULL`, nullable, indexed).
  - Chuyển `requester_membership_id` từ `nullable=False` sang `nullable=True` để Customer không có `Membership` vẫn tạo được request.
- **`request_messages`:**
  - Chuyển `author_membership_id` sang `nullable=True`.
  - Thêm `author_user_id` (`FK -> users.id`, nullable) và `author_project_member_id` (`FK -> project_members.id`, nullable).
- **`request_attachments`:**
  - Chuyển `uploaded_by_membership_id` sang `nullable=True`.
  - Thêm `uploaded_by_user_id` (`FK -> users.id`, nullable) và `uploaded_by_project_member_id` (`FK -> project_members.id`, nullable).

---

## 4. Thiết kế API Contract & Mã lỗi Chuẩn

Mọi tuyến API đều đặt dưới tiền tố `/api/v1` và dùng định dạng lỗi thống nhất từ [app/core/errors.py](file:///c:/GitHub/VADIRAS-FLOW/app/core/errors.py).

### 4.1 Bảng 7 nhóm API

| Nhóm | Method & Path | Dependency xác thực & quyền | Mô tả & Yêu cầu bảo mật |
|---|---|---|---|
| **1. Email verification & Account Auth** | `POST /api/v1/auth/account/register`<br>`POST /api/v1/auth/account/login`<br>`POST /api/v1/auth/account/refresh`<br>`POST /api/v1/auth/account/logout`<br>`POST /api/v1/auth/email-verification/send`<br>`POST /api/v1/auth/email-verification/resend`<br>`POST /api/v1/auth/email-verification/verify`<br>`PATCH /api/v1/auth/account/email` | Public cho `register`/`login`/`refresh`/`verify`; `get_current_user` cho `send`/`resend`/đổi email | Token ngẫu nhiên 1 lần, lưu `SHA-256`, có hạn; không ghi token thô vào log. Đổi email đặt lại `email_verified_at = NULL`. Mở rộng `/auth/me` trả thêm `email_verified`, `email_verified_at`. |
| **2. Business projects** | `GET /api/v1/business/projects`<br>`POST /api/v1/business/projects`<br>`GET /api/v1/business/projects/{project_id}`<br>`POST /api/v1/business/projects/{project_id}/close`<br>`POST /api/v1/business/projects/{project_id}/archive` | `get_current_actor` + `require_employee` + `projects:read` / `projects:manage` | Chỉ Business truyền `customer_account_ref` khi tạo. Khóa không cho đổi `customer_account_ref` khi đã có member (`CUSTOMER_REF_IMMUTABLE`). Chặn đóng/mời vào `INTERNAL_QUARANTINE`. |
| **3. Business invitations** | `GET /api/v1/business/projects/{project_id}/invitations`<br>`POST /api/v1/business/projects/{project_id}/invitations`<br>`POST /api/v1/business/projects/{project_id}/invitations/{invitation_id}/revoke` | `get_current_actor` + `require_employee` + `project_invitations:manage` | Chuẩn hóa `invited_email` bằng `strip().lower()`. Chặn nếu project đã đóng/lưu trữ (`PROJECT_UNAVAILABLE`). Tạo/gia hạn tự động hết hạn bản ghi `pending` quá hạn trước khi insert. |
| **4. Business members** | `GET /api/v1/business/projects/{project_id}/members`<br>`DELETE /api/v1/business/projects/{project_id}/members/{member_id}` | `get_current_actor` + `require_employee` + `project_members:manage` | Gỡ thành viên đổi `status = REMOVED`, `removed_at = now()`; **không đụng tới bảng `memberships`**. Quyền bị chặn từ request tiếp theo. |
| **5. Customer notifications** | `GET /api/v1/customer/invitations`<br>`POST /api/v1/customer/invitations/{invitation_id}/seen` | `get_current_user` | Chỉ liệt kê lời mời `pending`, `expires_at > now()`, `Project.status == ACTIVE`, và `invited_email == user.email.strip().lower()` khi `user.email_verified_at IS NOT NULL`. Nếu chưa xác minh: trả `items: []`, `email_verified: false`, `verification_required: true`. |
| **6. Customer invitation response** | `POST /api/v1/customer/invitations/{invitation_id}/accept`<br>`POST /api/v1/customer/invitations/{invitation_id}/decline` | `get_current_user` | Nếu email chưa xác minh hoặc không khớp: trả `404 NOT_FOUND` (không tiết lộ tồn tại). Xử lý trạng thái & race condition trong transaction (xem Mục 4.2 & Mục 5). |
| **7. Customer project workspace** | `GET /api/v1/customer/projects`<br>`GET /api/v1/customer/projects/{project_id}/requests`<br>`POST /api/v1/customer/projects/{project_id}/requests`<br>`GET /api/v1/customer/projects/{project_id}/requests/{request_id}`<br>`POST /api/v1/customer/projects/{project_id}/requests/{request_id}/messages`<br>`POST /api/v1/customer/projects/{project_id}/requests/{request_id}/clarifications`<br>`GET /api/v1/customer/projects/{project_id}/requests/{request_id}/verification` | `get_current_user` (list projects) / `get_current_project_scope(project_id)` (mọi endpoint theo project) | `org_id` & `customer_account_ref` lấy hoàn toàn từ `ProjectScope` (DB), bỏ qua/chặn mọi trường scope do client gửi. Request cha phải khớp `req.project_id == scope.project_id`, sai trả `404`. Chỉ trả/tạo tin nhắn và bằng chứng `CUSTOMER_VISIBLE`. |

### 4.2 Bảng mã lỗi & Hành vi chuẩn hóa

| Tình huống | HTTP Status | `error.code` | Ghi chú hành vi |
|---|---|---|---|
| Không thuộc project, project đã đóng/lưu trữ, member đã gỡ, hoặc email chưa verify / không khớp invitation | `404` | `NOT_FOUND` | Không phân biệt lý do để tránh lộ sự tồn tại của project, request hoặc lời mời. |
| Lời mời đã bị Business thu hồi trước khi accept/seen | `409` | `INVITATION_REVOKED` | UI hiển thị thông báo ngắn và làm mới danh sách Thông báo. |
| Lời mời đã quá `expires_at` khi accept | `409` | `INVITATION_EXPIRED` | Trong transaction cập nhật luôn `status = 'expired'` nếu còn `pending`, rồi trả `INVITATION_EXPIRED`. |
| Project đóng/lưu trữ khi thao tác lời mời (accept/create) | `409` | `PROJECT_UNAVAILABLE` | UI hiển thị thông báo ngắn và làm mới Thông báo. |
| Chấp nhận lặp bởi đúng user đã là thành viên từ lời mời đó | `200` | *(Idempotent)* | Nếu `invitation.status == 'accepted'` và `responded_by_user_id == user.id` và `ProjectMember` đang `ACTIVE` + `Project` đang `ACTIVE`, trả `200` thành công. |
| Từ chối lặp hoặc từ chối lời mời đã `expired` | `200` | *(Idempotent)* | Nếu `declined` hoặc `expired` (khớp email đã xác minh), trả `200` cùng trạng thái hiện tại, không báo lỗi gây nhiễu. |
| Token xác minh email sai / hết hạn / đã dùng | `400` / `409` | `EMAIL_VERIFICATION_TOKEN_INVALID` / `_EXPIRED` / `_USED` | Token đã dùng hoặc hết hạn không thể tái sử dụng. |

---

## 5. Thiết kế Dependency Scope, Transaction & Xử lý Cạnh tranh

### 5.1 Bộ Dependency Dùng chung (`app/modules/projects/dependencies.py`)

```text
get_current_user(Bearer JWT)
  ├─ Giải mã token (chấp nhận `access`, `user_access`, hoặc `personal` access token)
  ├─ Nạp `User` từ DB, kiểm tra `user.is_active is True`
  └─ Nếu là Enterprise token (`mid` có giá trị), vẫn kiểm tra user tồn tại/active (không cần Membership cho Customer)

get_current_project_scope(project_id, user = Depends(get_current_user))
  ├─ Truy vấn JOIN: ProjectMember + Project + Organization
  │    WHERE Project.id == project_id
  │      AND Project.status == 'ACTIVE'
  │      AND Project.project_kind == 'CUSTOMER_PROJECT'
  │      AND Organization.is_active IS TRUE
  │      AND ProjectMember.project_id == project_id
  │      AND ProjectMember.user_id == user.id
  │      AND ProjectMember.status == 'ACTIVE'
  ├─ Nếu None -> ném NotFoundError(code="NOT_FOUND") (HTTP 404)
  └─ Trả ProjectScope(user_id, project_member_id, project_id, organization_id, customer_account_ref, project_role)
```

- **Kiểm tra yêu cầu cha:** Mọi truy vấn `Request`, `RequestMessage`, `VerificationRun` hoặc `storage_key` thuộc tuyến `/customer/projects/{project_id}/...` đều lọc **đồng thời** `Request.id == request_id`, `Request.project_id == scope.project_id`, `Request.organization_id == scope.organization_id`. Nếu không có -> `404 NOT_FOUND`.
- **Không rò rỉ sang API nội bộ:** Mọi tuyến nội bộ tiếp tục dùng `get_current_actor` + `require_employee`, yêu cầu token Enterprise có `Membership(user_kind="EMPLOYEE", status="ACTIVE")`. User chỉ có `ProjectMember` không thể lấy Enterprise `EMPLOYEE` token hoặc vượt qua `require_employee`.

### 5.2 Quy tắc Transaction & Cạnh tranh (Concurrency)

1. **Tạo hoặc Gia hạn lời mời (`POST .../invitations`):**
   - Trong 1 transaction:
     - Khóa/kiểm tra `Project` đang `ACTIVE` và không phải `INTERNAL_QUARANTINE`.
     - Chạy `UPDATE project_invitations SET status = 'expired' WHERE project_id = :pid AND invited_email = :email AND status = 'pending' AND expires_at <= :now`.
     - Kiểm tra xem còn bản ghi `pending` hợp lệ không: nếu có -> gia hạn `expires_at`, cập nhật `role`/`invited_by_user_id` và trả bản ghi hiện có.
     - Nếu chưa có -> `INSERT` mới. Nếu có 2 request đồng thời gây `IntegrityError` tại unique partial index `(project_id, invited_email) WHERE status = 'pending'` -> rollback savepoint, đọc bản ghi `pending` vừa thắng và gia hạn/trả về nhất quán.

2. **Chấp nhận lời mời (`POST .../invitations/{id}/accept`):**
   - Kiểm tra nhanh `user.email_verified_at` và `invited_email == user.email.strip().lower()` -> sai trả `404 NOT_FOUND`.
   - Kiểm tra trạng thái hiện tại để xử lý idempotent (nếu đã `accepted` bởi chính `user.id` và `Project` đang `ACTIVE`, trả `200`).
   - Nếu `status == 'revoked'` -> `409 INVITATION_REVOKED`. Nếu `status == 'expired'` hoặc `expires_at <= now` -> cập nhật `status = 'expired'` và trả `409 INVITATION_EXPIRED`.
   - Kiểm tra `Project.status == 'ACTIVE'` -> nếu đóng/lưu trữ trả `409 PROJECT_UNAVAILABLE`.
   - Thực hiện **conditional atomic UPDATE**:
     ```sql
     UPDATE project_invitations
     SET status = 'accepted', responded_at = :now, responded_by_user_id = :uid
     WHERE id = :inv_id AND status = 'pending' AND expires_at > :now
     ```
   - Nếu `rowcount == 0` (đã có race với **Revoke**, **Close project**, hoặc **Accept** khác): đọc lại trạng thái mới nhất của `invitation` và `project` để trả đúng `INVITATION_REVOKED`, `PROJECT_UNAVAILABLE`, `INVITATION_EXPIRED`, hoặc idempotent `200`.
   - Nếu `rowcount == 1`: trong cùng transaction **UPSERT / tái kích hoạt `ProjectMember`**:
     - Tìm `(project_id, user_id)`: nếu đã tồn tại (`REMOVED` hoặc `ACTIVE`) -> cập nhật `status = 'ACTIVE'`, `role = invitation.role`, `joined_at = now`, `removed_at = None`; nếu chưa có -> `INSERT ProjectMember`.

3. **Race Thu hồi vs Chấp nhận & Đóng Project vs Chấp nhận:**
   - Thu hồi (`revoke`) cũng dùng conditional `UPDATE ... WHERE id = :inv_id AND status = 'pending'` (`rowcount == 1` mới thắng). Chỉ một trong hai thao tác `accept` hoặc `revoke` cập nhật được dòng `pending`; thao tác còn lại thấy trạng thái mới và trả mã lỗi tương ứng.
   - Khi đóng/lưu trữ `Project`: cập nhật `Project.status`, sau khi đóng thì mọi giao dịch `accept` tiếp theo bị chặn (`PROJECT_UNAVAILABLE`), và mọi workspace request bị chặn `404`.

---

## 6. Lộ trình Triển khai Chi tiết từng Giai đoạn

| Giai đoạn | Phạm vi tệp tạo mới / chỉnh sửa | Công việc chính | Lệnh xác minh |
|---|---|---|---|
| **Giai đoạn 0: Chốt hợp đồng & đồng bộ nhánh** | Tài liệu kế hoạch này *(đã xong)*; thống kê trước backfill | Chốt các câu hỏi `Q1–Q6` ở Mục 2 với nhóm sản phẩm/backend; chạy kiểm tra nhánh `dev` nếu chọn Phương án A. | `git status`, `py -3.11 -m pytest -q` |
| **Giai đoạn 1: Xác minh email** | `alembic/versions/00xx_email_verification.py`<br>`app/core/email.py`, `app/core/config.py`<br>`app/modules/identity/models.py`, `schemas.py`, `repository.py`, `service.py`, `router.py`, `dependencies.py`<br>`tests/integration/test_email_verification.py` | Thêm `users.email_verified_at`, bảng `email_verification_tokens`, `user_refresh_token_sessions`; API account auth + send/resend/verify + đổi email reset verify; tái sử dụng chung cho Personal. | `py -3.11 -m pytest tests/integration/test_email_verification.py tests/integration/test_auth_and_rbac.py -q` |
| **Giai đoạn 2: Bảng Project & Backfill** | `alembic/versions/00xx_projects_and_nullable_request_project.py`<br>`app/modules/projects/models.py`<br>`app/modules/requests/models.py`<br>`scripts/audit_customer_projects.py`, `scripts/backfill_customer_projects.py`<br>`data/seeds/demo_seed.py` | Tạo `projects`, `project_members`, `project_invitations` (kèm unique partial index); thêm `requests.project_id` nullable & cho phép `*_membership_id` nullable; tạo project mặc định theo `(org_id, customer_account_ref)` + project cách ly `INTERNAL_QUARANTINE`; backfill idempotent có báo cáo trước/sau. | `alembic upgrade head`; chạy `audit_customer_projects.py` & `backfill_customer_projects.py` 2 lần kiểm tra idempotent |
| **Giai đoạn 3: Cưỡng chế Project Scope** | `app/modules/projects/dependencies.py`, `repository.py`<br>`app/modules/requests/service.py`, `repository.py`<br>`app/modules/verification/service.py` | Xây dựng `get_current_user` và `get_current_project_scope(project_id)`; cô lập truy vấn request, message, clarification, verification theo `project_id`; chặn `404` truy cập chéo project, member bị gỡ, project đã đóng; giữ nguyên chặn API nội bộ nếu chỉ có `ProjectMember`. | `py -3.11 -m pytest tests/security/test_project_scope_isolation.py -q` |
| **Giai đoạn 4: Project & Invitation API** | `app/modules/projects/schemas.py`, `service.py`, `router.py`<br>`app/api/v1.py`, `data/seeds/demo_seed.py` | Bổ sung 4 quyền RBAC project vào seed & permissions; triển khai đầy đủ 7 nhóm endpoint Business/Customer; xử lý race condition, idempotency, seen/accept/decline/revoke/close/archive; công bố API contract cho Frontend từ bước này. | `py -3.11 -m pytest tests/integration/test_business_projects_and_invitations.py -q` |
| **Giai đoạn 5: Bắt buộc `project_id` & Gỡ fallback cũ** | `alembic/versions/00xx_enforce_request_project_not_null.py`<br>`app/modules/requests/service.py`, `repository.py`<br>`app/modules/verification/service.py` | Xác minh `SELECT COUNT(*) FROM requests WHERE project_id IS NULL == 0`; chạy `batch_alter_table` đặt `requests.project_id NOT NULL`; bỏ đường truy cập Customer cũ dựa riêng trên `customer_account_ref` & `Membership`; cập nhật `demo_seed.py` & `tests/conftest.py`. Có `downgrade()` rollback về nullable. | `alembic upgrade head`; `alembic downgrade -1`; `alembic upgrade head`; `py -3.11 -m pytest -q` |
| **Giai đoạn 6: Kiểm thử toàn diện & Bàn giao** | `tests/e2e/test_business_customer_e2e.py`, cập nhật `tests/security/test_customer_isolation.py`, tài liệu OpenAPI/contract | Chạy full suite kiểm thử đơn vị + tích hợp + bảo mật + E2E; kiểm thử migration trên dữ liệu mẫu có sẵn trước backfill; cập nhật API docs & ví dụ lỗi bàn giao Frontend. | `py -3.11 -m pytest -q` (100% pass) |

### 6.1 Kế hoạch Rollback Migration & Chuyển đổi An toàn (Giai đoạn 2 & 5)
1. Trước khi chạy `alembic upgrade head` ở Giai đoạn 5, script kiểm tra điều kiện tiên quyết bắt buộc xác nhận `0` bản ghi `requests.project_id IS NULL`. Nếu còn bản ghi trống, migration **từ chối nâng cấp** với thông báo rõ số lượng cần backfill.
2. Trong suốt Giai đoạn 3–4, giữ feature flag `LEGACY_CUSTOMER_REF_FALLBACK_ENABLED=false` mặc định trên môi trường mới, cho phép bật lại tạm nếu phát hiện dữ liệu legacy chưa kịp backfill trên staging.
3. Mỗi migration `00xx` đều có `downgrade()` đầy đủ dùng `op.batch_alter_table` (đưa `project_id` về `nullable=True` hoặc gỡ bảng mới nếu rollback hoàn toàn), không sửa lịch sử migration `0001..0008`.

---

## 7. Bộ Kiểm thử Bắt buộc & Điều kiện Bàn giao Frontend

### 7.1 Ánh xạ 1-1 Bộ kiểm thử bắt buộc theo kịch bản

| STT | Ca kiểm thử bắt buộc (trong `BACKEND_BUSINESS_CUSTOMER_SCENARIO.md`) | Tệp kiểm thử mục tiêu |
|---|---|---|
| 1 | Email chưa xác minh không liệt kê hoặc chấp nhận lời mời; email xác minh sai không thấy lời mời; token hết hạn/đã dùng bị chặn; đổi email phải xác minh lại | `tests/integration/test_email_verification.py` |
| 2 | Backfill giữ quyền Customer cũ đúng project; dữ liệu thiếu/sai khách hàng vào project cách ly `INTERNAL_QUARANTINE` chỉ nhân viên mới xem được; chạy lặp idempotent | `tests/integration/test_project_backfill_migration.py` |
| 3 | Truy cập chéo giữa hai project của cùng một khách hàng (`CUST-ACME`): list, detail, comment, clarification, verification/evidence đều bị chặn `404` | `tests/security/test_project_scope_isolation.py` |
| 4 | User chỉ có `ProjectMember` gọi API nội bộ (`/requests`, `/tasks`, `/workflows`, `/approvals`, `/audit-logs`, `/metrics/*`) bị từ chối; user có cả `Membership` + `ProjectMember` dùng đúng 2 ngữ cảnh | `tests/security/test_project_scope_isolation.py` |
| 5 | Gỡ `ProjectMember` hoặc đóng/lưu trữ `Project` làm request kế tiếp bị chặn `404` ngay lập tức | `tests/integration/test_business_projects_and_invitations.py` |
| 6 | Mời lại sau khi hết hạn; 2 request mời đồng thời (concurrency); mời lại người từng bị gỡ tái kích hoạt `ProjectMember` cũ | `tests/integration/test_invitation_concurrency.py` |
| 7 | Race condition `revoke` vs `accept` và `close/archive project` vs `accept`: chỉ 1 thao tác thắng, thao tác còn lại nhận mã lỗi chuẩn (`INVITATION_REVOKED` / `PROJECT_UNAVAILABLE`) | `tests/integration/test_invitation_concurrency.py` |
| 8 | Chấp nhận lặp, từ chối lặp và từ chối lời mời đã hết hạn cho kết quả idempotent `200` | `tests/integration/test_business_projects_and_invitations.py` |
| 9 | Storage / signed URL (nếu có): xác nhận hiện ngoài phạm vi MVP do chưa có endpoint file; chuẩn bị unit test cho helper `assert_attachment_project_scope` | `tests/unit/test_project_scope_helpers.py` |

### 7.2 Điều kiện bàn giao cho Frontend (Frontend Handover Checklist)
- Backend công bố OpenAPI (`/openapi.json`) và bảng quyền trả về tại `/api/v1/auth/me` (`permissions`, `email_verified`, `email_verified_at`).
- Business UI chỉ hiển thị nút tạo/đóng project, mời/thu hồi, gỡ thành viên theo danh sách `permissions` (`projects:manage`, `project_invitations:manage`, `project_members:manage`).
- Customer UI chỉ gọi `/api/v1/customer/invitations` sau đăng nhập; khi `email_verified = false`, hiển thị hướng dẫn xác minh email thay vì danh sách lời mời.
- Khi nhận `INVITATION_REVOKED`, `INVITATION_EXPIRED`, hoặc `PROJECT_UNAVAILABLE`, UI hiển thị thông báo ngắn và tải lại danh sách Thông báo / Dự án.
- Frontend tuyệt đối không tự gửi `org_id`, `customer_account_ref` để xin quyền workspace và không suy quyền từ email hay mã công ty.
