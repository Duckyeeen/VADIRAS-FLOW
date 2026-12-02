# PHÂN TÍCH CÁC TRƯỜNG HỢP SỬ DỤNG NỀN TẢNG VADIRAS FLOW
*(Phạm vi: Nội bộ doanh nghiệp, Giữa các doanh nghiệp, Với người dùng cá nhân và Không gian cá nhân độc lập)*

> **Nhánh tham chiếu:** `feat/backend-platform-v1` (có đối chiếu phần `Personal` tại `origin/dev`)  
> **Tài liệu nền:** [BACKEND_BUSINESS_CUSTOMER_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_BUSINESS_CUSTOMER_SCENARIO.md), [BACKEND_PERSONAL_USER_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_PERSONAL_USER_SCENARIO.md), [BACKEND_IMPLEMENTATION_PLAN.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_IMPLEMENTATION_PLAN.md)  
> **Mục đích:** Chuẩn hóa toàn bộ tác nhân, ranh giới ngữ cảnh, kịch bản sử dụng (Use Cases) và ma trận phân quyền làm cơ sở thiết kế cho kế hoạch triển khai Business/Customer và Personal.

---

## 1. Tổng quan Hệ sinh thái Tác nhân & Mô hình Phân tách Ngữ cảnh

Nền tảng **VADIRAS FLOW** vận hành trên kiến trúc **Modular Monolith** với một bảng danh tính chung (`users`) nhưng tách biệt nghiêm ngặt thành **3 không gian dữ liệu độc lập** và **2 tầng ủy quyền thực thi (con người vs. trợ lý AI)**. Một tài khoản `User` có thể đồng thời sở hữu một hoặc nhiều ngữ cảnh, nhưng mỗi phiên làm việc và mỗi nhóm API đều đi qua bộ kiểm tra phụ thuộc (*dependency*) riêng biệt để chống leo thang đặc quyền.

### 1.1 Năm nhóm tác nhân chính của nền tảng

| STT | Tác nhân | Định danh & Quan hệ CSDL | Phạm vi dữ liệu được phép | Ranh giới bất biến |
|---|---|---|---|---|
| 1 | **Nhân viên doanh nghiệp** (`Enterprise Employee`) | `User` + `Membership(user_kind="EMPLOYEE", status="ACTIVE")` + `Department` + `MembershipRole`/`Role`/`Permission` | Tài nguyên nội bộ thuộc đúng `organization_id` theo tập quyền RBAC nạp mới từ CSDL | Không đọc/ghi được dữ liệu tổ chức khác (`CROSS_ORGANIZATION_FORBIDDEN` / `404`); bị lọc quyền theo `requests:read_all` vs `requests:read_own` |
| 2 | **Khách hàng theo dự án** (`Project Customer`) | `User` (email đã xác minh) + `ProjectMember(status="ACTIVE")` gắn với `Project(organization_id, customer_account_ref)` | Chỉ xem và thao tác `Request`, `RequestMessage(CUSTOMER_VISIBLE)`, `Clarification` và kết quả xác minh `CUSTOMER_VISIBLE` thuộc đúng `project_id` đang `ACTIVE` | **Không có `Membership` cấp tổ chức**; gọi mọi API nội bộ đều bị từ chối; truy cập dự án khác trả `404` |
| 3 | **Người dùng cá nhân** (`Personal User`) | `User` + `PersonalWorkspace(user_id)` + `PersonalRefreshTokenSession` *(đã có trên nhánh `origin/dev`, migration `0009`)* | Chỉ hồ sơ và không gian cá nhân (`workspace_id`) thuộc `users.id` của chính mình | Không cần `Organization`/`Membership`; không thể dùng Personal Access Token để gọi API doanh nghiệp |
| 4 | **Người dùng ngữ cảnh kép** (`Dual-Context User`) | Một bản ghi `User` đồng thời có `Membership` tại Doanh nghiệp A và `ProjectMember` tại Dự án của Doanh nghiệp B (và/hoặc `PersonalWorkspace`) | Giữ nguyên cả hai ngữ cảnh tách biệt hoàn toàn theo tuyến API & dependency | Quyền nhân viên ở Doanh nghiệp A không mang sang Doanh nghiệp B; quyền `ProjectMember` ở B không tự mở quyền nội bộ ở A hoặc B |
| 5 | **Trợ lý AI** (`AI Agent Identity`) | `AgentIdentity` (9 vai trò) + `AgentCapability` + `AgentToolGrant` | Dữ liệu đã làm sạch (`sanitized_description`) và tri thức được phép trong `organization_id` | Chỉ đề xuất và phân tích; mọi thao tác ghi ngoài hệ thống phải qua `PolicyEngine`, `ApprovalGuard`, `ToolBroker` và `ExecutionGuard` |

### 1.2 Sơ đồ Phân tách 3 Không gian Dữ liệu

```mermaid
flowchart TB
    U["Bảng users (email, email_verified_at, password_hash, is_active)"]

    U -->|"Membership + Department + Role/Permission"| ORG["Không gian Doanh nghiệp (Enterprise Org Space)"]
    U -->|"ProjectMember ACTIVE + Project ACTIVE"| PRJ["Không gian Dự án Khách hàng (Customer Project Space)"]
    U -->|"PersonalWorkspace"| PER["Không gian Cá nhân (Personal Space)"]

    subgraph ORG_DEP["Dependency: get_current_actor -> require_employee"]
        ORG --> O1["Quản lý 6 phòng ban, Yêu cầu, Đầu việc, Quy trình DSL, Phê duyệt, Audit, Metrics, Memory"]
        ORG --> O2["Quản trị Business: Tạo Project, Mời Customer, Thu hồi, Gỡ member, Đóng Project"]
    end

    subgraph PRJ_DEP["Dependency: get_current_user -> get_current_project_scope"]
        PRJ --> P1["Thông báo lời mời (chỉ email đã xác minh khớp trim+lowercase)"]
        PRJ --> P2["Workspace theo project_id: Gửi Request, Bình luận CUSTOMER_VISIBLE, Trả lời Clarification"]
    end

    subgraph PER_DEP["Dependency: get_current_personal_actor"]
        PER --> R1["Tài khoản cá nhân, PersonalWorkspace, Phiên refresh độc lập"]
    end

    ORG_DEP -.->|"Chặn 403/404 nếu thiếu Membership EMPLOYEE"| PRJ_DEP
    PER_DEP -.->|"Chặn 401/403 nếu gọi API Doanh nghiệp"| ORG_DEP
```

---

## 2. Nhóm 1 — Trường hợp sử dụng Nội bộ Doanh nghiệp (Intra-Enterprise / B2E)

| Mã UC | Tên trường hợp sử dụng | Tác nhân | Hiện trạng Backend (`feat/backend-platform-v1`) | Phân hệ chính |
|---|---|---|---|---|
| `UC-INT-01` | Tiếp nhận & làm sạch yêu cầu nội bộ | Nhân viên (`EMPLOYEE`), Quản lý, Admin | **Đã có** | `requests` |
| `UC-INT-02` | Phân tích đa tác tử AI (Swarm 9 trợ lý) | Nhân viên có quyền, 9 `AgentIdentity` | **Đã có** | `ai_intelligence` |
| `UC-INT-03` | Thiết kế, kiểm định 7 tầng Workflow DSL & chạy Temporal | Quản lý, Admin, `Temporal Worker` | **Đã có** | `workflows`, `runtime` |
| `UC-INT-04` | Quản trị rủi ro 7 yếu tố & phê duyệt HITL | Quản lý, Chuyên viên Bảo mật (`approvals:decide`) | **Đã có** | `governance` |
| `UC-INT-05` | Điều phối đầu việc con người & tích hợp ngoài (GitHub) | Nhân viên xử lý (`worker`), Quản lý | **Đã có** | `requests`, `connectors` |
| `UC-INT-06` | Xác minh đối chiếu ngược & Nhật ký kiểm toán | Hệ thống xác minh, Kiểm toán viên (`audit:read`) | **Đã có** | `verification` |
| `UC-INT-07` | Bộ nhớ tri thức `pgvector` & Giám sát SSE / Metrics | Nhân viên, Quản lý, Admin | **Đã có** | `memory`, `observability` |
| `UC-INT-08` | Quản trị thành viên, phòng ban, RBAC & xoay vòng phiên | Admin, Quản lý (`users:read`, `departments:read`) | **Đã có** *(chưa có quản trị Project/Lời mời)* | `identity` |

### Chi tiết từng Use Case nội bộ

#### `UC-INT-01` — Tiếp nhận và làm sạch yêu cầu nội bộ
- **Tiền điều kiện:** Người gọi là nhân viên đang hoạt động (`MembershipStatus.ACTIVE`, `user_kind = EMPLOYEE`) và có quyền `requests:create`.
- **Luồng nghiệp vụ chính:**
  1. Nhân viên gửi yêu cầu thuộc một trong 5 loại (`INCIDENT`, `CHANGE`, `SERVICE_REQUEST`, `ONBOARDING`, `INTERNAL_TASK`) kèm tiêu đề, mô tả và `Idempotency-Key` tùy chọn.
  2. Hệ thống (`intake`) tự động che dữ liệu nhạy cảm (email, SĐT, thẻ, khóa) vào `sanitized_description`, ghi nhận `pii_redactions_json`, quét dấu hiệu cài cắm lệnh (`injection_flags_json`) và tính `content_hash`.
  3. Gán phòng ban tiếp nhận mặc định (hoặc theo `department_code`), sinh `request_number` tuần tự theo tổ chức (`REQ-xxxxxx`) và lưu người gửi vào `request_participants`.
  4. Nếu gửi trùng `Idempotency-Key` trong cùng tổ chức, trả về bản ghi cũ với HTTP `200` thay vì tạo trùng.
- **Ranh giới an toàn:** Nhân viên không có `requests:read_all` chỉ xem được yêu cầu do chính mình tạo (`requests:read_own`). Bản ghi `INTERNAL_TASK` không bao giờ lộ ra phía khách hàng.
- **Ghi chú mở rộng giai đoạn tới:** Khi bật `project_id NOT NULL` (Giai đoạn 5 của kịch bản Business/Customer), các yêu cầu nội bộ thuần túy (`INTERNAL_TASK`, `CHANGE` nội bộ) sẽ gắn vào một `Project` cách ly nội bộ (`INTERNAL_QUARANTINE`) không có thành viên khách hàng nào.

#### `UC-INT-02` — Phân tích đa tác tử AI có giới hạn an toàn
- **Tiền điều kiện:** Nhân viên nội bộ (`require_employee`) có quyền kích hoạt phân tích trên yêu cầu thuộc cùng tổ chức.
- **Luồng nghiệp vụ chính:**
  1. Hệ thống chỉ đưa `sanitized_description` (không đưa `description` gốc) cùng tri thức phù hợp cho nhóm 9 trợ lý AI (`supervisor`, `request_analyst`, `technical_analyst`, `operations_analyst`, `security_risk_analyst`, `workflow_planner`, `critic_reviewer`, `executor_worker`, `verification_worker`).
  2. Tối đa `swarm_max_concurrent = 4` tác nhân chạy song song và `swarm_max_rounds = 2` vòng phản biện.
  3. Kết quả lưu thành phiên bản `RequestAnalysis` (`version_number`, `decision_summary`, `assumptions_json`, `evidence_refs_json`, `confidence_score`); không lưu hay trả ra chuỗi suy nghĩ ẩn.
- **Ranh giới an toàn:** Đầu ra AI được xem là dữ liệu chưa đáng tin cậy, phải qua kiểm tra schema trước khi lưu; trợ lý AI không thể tự duyệt hoặc gọi thẳng API ngoài.

#### `UC-INT-03` — Thiết kế, kiểm định 7 tầng Workflow DSL v1 & chạy bền vững Temporal
- **Tiền điều kiện:** Nhân viên nội bộ có quyền `workflows:manage`.
- **Luồng nghiệp vụ chính:**
  1. Tạo hoặc chọn mẫu sơ đồ quy trình JSON DAG từ 12 loại bước chuẩn (`NodeType`).
  2. Bộ kiểm định 7 tầng (`validator.py`) kiểm tra cấu trúc đồ thị, điều kiện rẽ nhánh, phạm vi công cụ và tính hợp lệ của node trước khi xuất bản.
  3. Khởi chạy `WorkflowRun` trên Temporal (hỗ trợ `pause`, `resume`, `cancel`, hẹn giờ SLA, retry bền vững).

#### `UC-INT-04` — Đánh giá rủi ro 7 yếu tố & Phê duyệt HITL
- **Tiền điều kiện:** Lượt chạy gặp bước rủi ro cao hoặc chính sách `PolicyEngine` yêu cầu phê duyệt của con người (`approvals:decide`).
- **Luồng nghiệp vụ chính:**
  1. `risk.py` chấm điểm theo 7 yếu tố; `ApprovalGuard` tạo yêu cầu phê duyệt gắn chặt `parameter_hash`.
  2. Người duyệt (Quản lý / Bảo mật) xem chi tiết và ra quyết định; bất kỳ thay đổi tham số thực thi nào làm lệch `parameter_hash` sẽ vô hiệu hóa lệnh duyệt cũ.
  3. `ExecutionGuard` kiểm tra lại lần cuối quyền, chính sách và chữ ký phê duyệt trước khi `ToolBroker` được phép chạy.

#### `UC-INT-05` — Điều phối đầu việc con người & Tích hợp ngoài (GitHub)
- **Tiền điều kiện:** Nhân viên nội bộ có quyền `tasks:manage` / `tasks:read` hoặc kết nối ngoài đã được cấu hình trong `connectors`.
- **Luồng nghiệp vụ chính:**
  1. Tạo `HumanTask` gắn vào `Request` (mặc định `visibility = INTERNAL_ONLY`), nhân viên nhận việc (`claim`), báo vướng (`block`) hoặc hoàn tất (`complete` kèm `evidence`).
  2. Tác vụ ngoài đi qua `ToolBroker` -> `MockGitHubConnector` hoặc `GitHubApp` (chỉ trong danh sách `github_allowed_repos`), sử dụng bảng chống trùng lặp và nhận cập nhật bất đồng bộ qua webhook xác thực HMAC-SHA256 + `reconciler`.
- **Ranh giới an toàn:** Khách hàng bị chặn tuyệt đối ở `/api/v1/tasks*` (`403 INTERNAL_ONLY_RESOURCE`) và không thấy `human_tasks` trong chi tiết yêu cầu.

#### `UC-INT-06` — Xác minh đối chiếu ngược & Nhật ký kiểm toán
- **Tiền điều kiện:** Bước thực thi đã hoàn tất hoặc Kiểm toán viên (`audit:read` / `approvals:decide` / `requests:read_all`) tra cứu.
- **Luồng nghiệp vụ chính:**
  1. Bộ xác minh đọc ngược lại trạng thái thực tế ở nguồn đích và phân loại kết quả (`VERIFIED`, `PARTIALLY_VERIFIED`, `FAILED`, `UNVERIFIED`), tách `access_classification` thành `CUSTOMER_VISIBLE` và `INTERNAL_ONLY`.
  2. Mọi hành động nhạy cảm ghi nối vào bảng `audit_logs` dạng chỉ thêm mới (*append-only*), gắn `correlation_id`, `policy_decision`, `approval_id`, `parameter_hash`.

#### `UC-INT-07` — Bộ nhớ tri thức `pgvector` & Giám sát thời gian thực
- **Tiền điều kiện:** Nhân viên nội bộ truy xuất hoặc thăng hạng tri thức; xem luồng SSE `/workflow-runs/{run_id}/events` và 7 nhóm `/metrics/*`.
- **Luồng nghiệp vụ chính:**
  1. Tìm kiếm ngữ nghĩa lọc bắt buộc theo `organization_id` và `access_classification` trước khi xếp hạng tương đồng.
  2. Sự kiện trạng thái được ghi cùng transaction vào `outbox_events` và đẩy qua SSE; bộ thống kê tổng hợp `overview`, `sla`, `automation`, `cost`, `agents`, `departments`, `industries`.

#### `UC-INT-08` — Quản trị tổ chức, phòng ban, RBAC & Phiên đăng nhập
- **Tiền điều kiện:** Tài khoản có `Membership` đang `ACTIVE` trong `Organization` đang `is_active = True`.
- **Luồng nghiệp vụ chính:**
  1. Đăng nhập lấy cặp `access_token` + `refresh_token` (`Argon2id` + `JWT`); mỗi request đều nạp mới quyền từ CSDL qua `resolve_current_actor` để việc thu hồi quyền có hiệu lực tức thì.
  2. Xoay vòng `refresh_token` dùng một lần; nếu phát hiện dùng lại thẻ đã thu hồi (`REFRESH_TOKEN_REUSED`), thu hồi toàn bộ phiên của `membership_id`.
- **Khoảng trống cần bổ sung:** Hiện chưa có nhóm endpoint Business để tạo/đóng `Project`, mời/thu hồi `ProjectInvitation` và quản lý `ProjectMember`.

---

## 3. Nhóm 2 — Trường hợp sử dụng Giữa các Doanh nghiệp (Inter-Enterprise / B2B & Multi-Tenant)

| Mã UC | Tên trường hợp sử dụng | Tác nhân | Hiện trạng Backend | Trạng thái sau cập nhật |
|---|---|---|---|---|
| `UC-B2B-01` | Cô lập hoàn toàn giữa nhiều tổ chức thuê bao độc lập | Doanh nghiệp A vs. Doanh nghiệp B | **Đã có** | Giữ nguyên + kiểm tra thêm trên `Project` |
| `UC-B2B-02` | Doanh nghiệp tạo & quản trị nhiều `Project` cho đối tác B2B | Admin / Quản lý Business (`projects:manage`) | **Chưa có** | Cần xây dựng (Giai đoạn 2, 4) |
| `UC-B2B-03` | Mời nhân sự phía doanh nghiệp khách hàng vào đúng `Project` | Business + Đại diện đối tác | **Chưa có** | Cần xây dựng (Giai đoạn 1, 2, 4) |
| `UC-B2B-04` | Cộng tác xử lý yêu cầu B2B tách biệt theo từng `project_id` | Nhân viên Business + `ProjectMember` | **Cơ chế cũ theo `customer_account_ref`** | Chuyển sang `project_id` scope (Giai đoạn 3, 5) |
| `UC-B2B-05` | Gỡ thành viên, mời lại & đóng/lưu trữ `Project` khi kết thúc hợp đồng | Business (`project_members:manage`, `projects:manage`) | **Chưa có** | Cần xây dựng (Giai đoạn 3, 4) |
| `UC-B2B-06` | Ngữ cảnh kép liên doanh nghiệp (Nhân viên A đồng thời là Customer dự án B) | `Dual-Context User` | **Chưa có** (hiện buộc 2 `Membership` riêng & token chọn 1 org) | Cần tách dependency (Giai đoạn 3, 4) |

### Chi tiết từng Use Case giữa các doanh nghiệp

#### `UC-B2B-01` — Cô lập hoàn toàn giữa nhiều doanh nghiệp độc lập (Multi-Org Isolation)
- **Kịch bản:** Tổ chức A (`vadiras-demo`) và Tổ chức B (`other-org`) cùng vận hành trên một cụm VADIRAS FLOW.
- **Quy tắc:** Mọi truy vấn dữ liệu nghiệp vụ đều bắt buộc lọc theo `organization_id` lấy từ token/DB (không bao giờ nhận từ client). Tài khoản thuộc Tổ chức B gọi vào ID tài nguyên của Tổ chức A nhận `404`.

#### `UC-B2B-02` — Tạo và quản trị nhiều `Project` riêng biệt cho cùng một khách hàng B2B
- **Tác nhân:** Nhân viên Business có quyền quản trị dự án (`projects:manage`).
- **Luồng nghiệp vụ:**
  1. Doanh nghiệp cung cấp dịch vụ ký nhiều hợp đồng/dự án với cùng một đối tác (ví dụ `CUST-ACME` có `PRJ-ACME-ERP` và `PRJ-ACME-DATA`).
  2. Business tạo từng `Project` gắn cố định `(organization_id, customer_account_ref)`.
  3. Khi `Project` chưa có thành viên, Business có thể xem xét cấu hình; **ngay khi đã có `ProjectMember` (kể cả đã từng có thành viên)**, `customer_account_ref` bị khóa bất biến (`CUSTOMER_REF_IMMUTABLE`) để ngăn rò rỉ dữ liệu chéo giữa các khách hàng.
- **Lợi ích so với hiện tại:** Hiện tại trong [requests/service.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/requests/service.py#L58-L69), mọi `CUSTOMER_CONTACT` có cùng `customer_account_ref` đều nhìn thấy toàn bộ request của nhau. Tách theo `project_id` giúp hai dự án của cùng một doanh nghiệp khách hàng vẫn cách ly tuyệt đối.

#### `UC-B2B-03` — Mời nhân sự doanh nghiệp đối tác vào `Project` không cần tạo `Membership` nội bộ
- **Tác nhân:** Nhân viên Business (`project_invitations:manage`) và nhân sự đối tác (Customer).
- **Luồng nghiệp vụ:**
  1. Business nhập `invited_email`, vai trò dự án và thời hạn; backend chuẩn hóa `trim().lower()` (không chuẩn hóa alias Gmail như dấu chấm hoặc `+tag`), kiểm tra `Project` đang `ACTIVE` và đảm bảo chỉ có tối đa 1 lời mời `pending` cho cặp `(project_id, invited_email)`.
  2. **MVP không gửi email lời mời**; lời mời chỉ xuất hiện trong mục **Thông báo** của ứng dụng sau khi nhân sự đối tác đăng nhập và đã xác minh email trùng khớp chính xác.
  3. Khi chấp nhận, hệ thống tạo `ProjectMember(status="ACTIVE")` — **tuyệt đối không tạo `Membership`** cho tổ chức cung cấp dịch vụ.

#### `UC-B2B-04` — Cộng tác yêu cầu B2B trong `Customer Project Workspace`
- **Tác nhân:** Thành viên dự án (`ProjectMember` `ACTIVE`) và nhân viên xử lý của Doanh nghiệp.
- **Luồng nghiệp vụ:**
  1. Khách hàng liệt kê các `Project` mình đang tham gia và thao tác qua các tuyến gắn `project_id`.
  2. Backend lấy `organization_id` và `customer_account_ref` trực tiếp từ bản ghi `Project` trong CSDL (không tin dữ liệu client gửi).
  3. Khách hàng tạo `Request`, xem danh sách/chi tiết request trong đúng `project_id`, gửi bình luận `CUSTOMER_VISIBLE`, trả lời `Clarification` khi trạng thái là `NEEDS_INFORMATION`, và xem kết quả xác minh `CUSTOMER_VISIBLE`.
  4. Nhân viên nội bộ vẫn xử lý điều phối, chạy AI/Workflow, tạo `HumanTask`, ghi chú `INTERNAL_ONLY` bình thường trong `organization_id` tương ứng.

#### `UC-B2B-05` — Quản trị thay đổi nhân sự đối tác & Kết thúc dự án
- **Kịch bản:** Nhân sự phía đối tác nghỉ việc hoặc chuyển bộ phận; hoặc dự án B2B đã nghiệm thu xong.
- **Luồng nghiệp vụ:**
  1. Business gọi API gỡ `ProjectMember` (chuyển `status = REMOVED`, ghi `removed_at`) -> quyền truy cập dự án của người đó bị chặn ngay ở request kế tiếp (`404`), **không ảnh hưởng** tới `Membership` nội bộ của họ (nếu có) hoặc các dự án khác họ đang tham gia.
  2. Nếu người từng bị gỡ được mời lại và chấp nhận -> **tái kích hoạt** bản ghi `ProjectMember` cũ (cập nhật `role`, `status = ACTIVE`, `joined_at`, xóa `removed_at`), không tạo bản ghi trùng.
  3. Khi Business đóng hoặc lưu trữ `Project` -> mọi lời mời `pending` không còn chấp nhận được (`PROJECT_UNAVAILABLE`) và mọi thao tác workspace của Customer trên `project_id` đó bị chặn từ request kế tiếp (`404`).

#### `UC-B2B-06` — Người dùng ngữ cảnh kép liên doanh nghiệp (Dual-Context B2B)
- **Kịch bản:** Kỹ sư Minh là nhân viên (`Membership(EMPLOYEE)`) tại Công ty A, đồng thời được Công ty B mời làm `ProjectMember` trong dự án triển khai phần mềm cho Công ty A.
- **Luồng nghiệp vụ:**
  1. Khi Minh thao tác công việc nội bộ Công ty A, Minh dùng phiên/tuyến nội bộ qua dependency `get_current_actor` (yêu cầu `Membership` `EMPLOYEE` của A).
  2. Khi Minh theo dõi yêu cầu hỗ trợ gửi cho Công ty B, Minh dùng tuyến Customer Workspace theo `project_id` của B qua dependency `get_current_project_scope` (chỉ kiểm tra `User` + `ProjectMember` của dự án B).
  3. Hai ngữ cảnh không bao giờ trộn lẫn: Minh không thể dùng token/vai trò ở A để xem request nội bộ của B, và ngược lại.

### Sơ đồ Luồng tương tác B2B trọn vẹn

```mermaid
sequenceDiagram
    autonumber
    actor BIZ as Nhân viên Business (Org B)
    participant API as Vadiras Flow Backend
    actor CUST as Đối tác / Cá nhân (User)

    BIZ->>API: POST /api/v1/business/projects (customer_account_ref="CUST-ACME")
    API-->>BIZ: 201 Created (project_id, status=ACTIVE)
    BIZ->>API: POST /api/v1/business/projects/{project_id}/invitations (invited_email="minh@acme.vn")
    API-->>BIZ: 201 Created (status=pending)

    Note over CUST,API: CUST đăng nhập bằng tài khoản User (chưa xác minh email)
    CUST->>API: GET /api/v1/customer/invitations
    API-->>CUST: 200 OK (items=[], email_verified=false, verification_required=true)

    CUST->>API: POST /api/v1/auth/email-verification/verify (token 1 lần)
    API-->>CUST: 200 OK (email_verified_at đã cập nhật)

    CUST->>API: GET /api/v1/customer/invitations
    API-->>CUST: 200 OK (hiển thị lời mời vào Project của Org B)

    CUST->>API: POST /api/v1/customer/invitations/{inv_id}/accept
    API-->>CUST: 200 OK (tạo ProjectMember ACTIVE; KHÔNG tạo Membership)

    CUST->>API: POST /api/v1/customer/projects/{project_id}/requests
    API-->>CUST: 201 Created (gắn project_id & org_id từ DB)

    CUST->>API: GET /api/v1/customer/projects/{other_project_id}/requests
    API-->>CUST: 404 NOT_FOUND (chống tiết lộ tồn tại)

    CUST->>API: GET /api/v1/tasks (API nội bộ)
    API-->>CUST: 401/403 (User chỉ có ProjectMember bị từ chối)
```

---

## 4. Nhóm 3 — Trường hợp sử dụng Giữa Doanh nghiệp và Người dùng Cá nhân (B2C / Business ↔ Individual)

| Mã UC | Tên trường hợp sử dụng | Tác nhân | Hiện trạng Backend |
|---|---|---|---|
| `UC-B2C-01` | Đăng ký/đăng nhập & xác minh email bắt buộc cho người dùng cá nhân | Người dùng cá nhân | **Chưa có** (Giai đoạn 1) |
| `UC-B2C-02` | Tra cứu thông báo lời mời trong app, đánh dấu đã xem, chấp nhận/từ chối | Người dùng cá nhân | **Chưa có** (Giai đoạn 4) |
| `UC-B2C-03` | Khách hàng cá nhân / freelancer tương tác dịch vụ với doanh nghiệp theo dự án | Người dùng cá nhân (`ProjectMember`) | **Chưa có** (Giai đoạn 3, 4) |
| `UC-B2C-04` | Chuyển đổi linh hoạt giữa `PersonalWorkspace` và nhiều dự án của nhiều doanh nghiệp | Người dùng cá nhân | **Chưa có** (kết hợp `0009` + Project scope) |
| `UC-B2C-05` | Thu hồi quyền truy cập dự án doanh nghiệp mà vẫn bảo toàn tài khoản cá nhân | Business & Người dùng cá nhân | **Chưa có** (Giai đoạn 3, 4) |

### Chi tiết từng Use Case giữa Doanh nghiệp và Người dùng cá nhân

#### `UC-B2C-01` — Xác minh email bắt buộc trước khi nhận lời mời từ doanh nghiệp
- **Bối cảnh:** Người dùng cá nhân tự tạo tài khoản (hoặc tài khoản cũ chưa có `email_verified_at`) đăng nhập vào hệ thống.
- **Luồng nghiệp vụ:**
  1. Nếu chưa xác minh email (`email_verified_at IS NULL`), khi mở mục Thông báo, backend trả danh sách rỗng kèm cờ gợi ý xác minh email, tuyệt đối không tiết lộ đang có lời mời nào chờ sẵn.
  2. Người dùng yêu cầu gửi/gửi lại email xác minh -> backend sinh token ngẫu nhiên, lưu bản băm (`token_hash`) có hạn sử dụng, không ghi token thô vào log.
  3. Khi người dùng xác minh thành công (`used_at` được đánh dấu, không thể tái sử dụng token), trạng thái `email_verified_at` được ghi nhận.
  4. **Đổi email:** Nếu người dùng thay đổi địa chỉ email, `email_verified_at` bị đặt lại `NULL` và phải xác minh lại email mới trước khi xem/nhận lời mời cho địa chỉ mới.

#### `UC-B2C-02` — Nhận, đánh dấu đã xem và phản hồi lời mời từ Doanh nghiệp
- **Luồng nghiệp vụ:**
  1. Sau khi đăng nhập với email đã xác minh, người dùng gọi API Thông báo để liệt kê các lời mời `pending` khớp chính xác `email.strip().lower()` (không chuẩn hóa alias Gmail như `a.b+1@gmail.com` thành `ab@gmail.com`).
  2. Người dùng đánh dấu đã xem (`seen_at`) để cập nhật badge thông báo trên UI.
  3. Người dùng chọn **Chấp nhận** (hệ thống kiểm tra trong transaction: lời mời `pending`, `expires_at > now()`, email đã xác minh khớp, `Project` đang `ACTIVE`) hoặc **Từ chối** (idempotent kể cả khi đã hết hạn).
  4. Nếu Business vừa thu hồi hoặc đóng dự án trước đó vài mili-giây, API trả mã lỗi rõ ràng (`INVITATION_REVOKED`, `INVITATION_EXPIRED`, `PROJECT_UNAVAILABLE`) để UI thông báo ngắn gọn và tải lại danh sách.

#### `UC-B2C-03` — Tương tác dịch vụ B2C trong `Customer Project Workspace`
- **Bối cảnh:** Một khách hàng cá nhân, chuyên gia tư vấn độc lập hoặc đối tác giao hàng được Doanh nghiệp cấp quyền vào một dự án hỗ trợ/triển khai riêng.
- **Luồng nghiệp vụ:**
  1. Người dùng cá nhân chọn dự án trong danh sách dự án đã tham gia.
  2. Gửi yêu cầu hỗ trợ, sự cố hoặc câu hỏi làm rõ; theo dõi tiến độ xử lý (`status`, `business_outcome`) và trao đổi tin nhắn `CUSTOMER_VISIBLE`.
  3. Mọi dữ liệu nội bộ của Doanh nghiệp (`sanitized_description`, `pii_redactions`, `injection_flags`, `human_tasks`, `INTERNAL_ONLY` messages/evidences) được lọc bỏ hoàn toàn.

#### `UC-B2C-04` — Chuyển đổi ngữ cảnh giữa Không gian Cá nhân và nhiều Dự án Doanh nghiệp
- **Kịch bản:** Một freelancer (Lan) có `PersonalWorkspace` riêng, đồng thời tham gia Dự án X của Doanh nghiệp A và Dự án Y của Doanh nghiệp B bằng cùng một tài khoản email đã xác minh.
- **Quy tắc:** Khi chuyển qua lại trên giao diện, frontend chỉ đổi ngữ cảnh gọi API (`/api/v1/personal/*` vs `/api/v1/customer/projects/{project_x}/*` vs `/api/v1/customer/projects/{project_y}/*`). Backend luôn đối chiếu quyền tại CSDL theo đúng `user_id` và `project_id` tương ứng.

#### `UC-B2C-05` — Kết thúc cộng tác không làm mất tài khoản cá nhân
- **Kịch bản:** Doanh nghiệp A gỡ Lan khỏi Dự án X hoặc đóng Dự án X.
- **Kết quả:** Request kế tiếp của Lan vào `project_x` bị chặn `404` ngay lập tức, nhưng Lan vẫn đăng nhập bình thường, vẫn sử dụng `PersonalWorkspace` và vẫn truy cập Dự án Y của Doanh nghiệp B.

---

## 5. Nhóm 4 — Trường hợp sử dụng của Người dùng Cá nhân Độc lập (Personal Workspace)

| Mã UC | Tên trường hợp sử dụng | Tác nhân | Hiện trạng thực tế trong Repo | Giai đoạn triển khai |
|---|---|---|---|---|
| `UC-PER-01` | Tự tạo tài khoản Personal không lộ email trùng & khởi tạo `PersonalWorkspace` | Người dùng cá nhân | **Một phần ở `origin/dev`** (`0009_personal_workspaces`: tạo `User` + `PersonalWorkspace`, nhưng đang trả `409` lộ email trùng và tắt ở `prod`); **chưa có trên `feat/backend-platform-v1`** | Giai đoạn 1 |
| `UC-PER-02` | Xác minh email bắt buộc (rate-limit gửi lại) & khôi phục mật khẩu | Người dùng cá nhân | **Chưa có** (chưa có `email_verified_at`, bảng token xác minh hay password reset) | Giai đoạn 1 |
| `UC-PER-03` | Đăng nhập Personal, xem & chuyển đổi ngữ cảnh hợp lệ (Personal / Business / Customer) | Người dùng cá nhân / Đa ngữ cảnh | **Một phần ở `origin/dev`** (`POST /auth/personal/login`, `GET /personal/me`); chưa có Context Discovery & Switching | Giai đoạn 1 |
| `UC-PER-04` | Tạo & xử lý yêu cầu (`Request`), tác vụ cá nhân và tin nhắn riêng tư trong `PersonalWorkspace` | Người dùng cá nhân | **Chưa có** (`requests` đang bắt buộc `organization_id` & `requester_membership_id` NOT NULL) | Giai đoạn 2 |
| `UC-PER-05` | Dùng trợ lý AI cá nhân & kiểm soát hành động rủi ro hoặc ghi ngoài theo policy | Người dùng cá nhân, `AgentIdentity` | **Chưa có** (`ai_intelligence` & `governance` đang gắn `OrgScopedMixin` & `Membership`) | Giai đoạn 4 |
| `UC-PER-06` | Thiết kế, kiểm định 7 tầng Workflow DSL, publish và chạy bền vững trên Temporal kèm SSE lọc owner | Người dùng cá nhân, `Temporal Worker` | **Chưa có** (`workflows`, `runtime`, `outbox_events` đang bắt buộc `organization_id` & `started_by_membership_id`) | Giai đoạn 3 |
| `UC-PER-07` | Tra cứu lịch sử cá nhân (yêu cầu, phiên chạy, hoạt động) & bộ nhớ tri thức riêng tư | Người dùng cá nhân | **Chưa có** (`memory_items` & `audit_logs` đang bắt buộc `organization_id`) | Giai đoạn 5 |
| `UC-PER-08` | Đổi mật khẩu, thu hồi toàn bộ phiên, xuất dữ liệu & đóng/xóa tài khoản theo retention policy | Người dùng cá nhân | **Chưa có** | Giai đoạn 5 |

### Chi tiết từng Use Case của Người dùng cá nhân

#### `UC-PER-01` — Tự đăng ký tài khoản Personal không lộ email trùng
- **Tiền điều kiện:** Không cần `Organization`, `Department`, `Membership` hay `organization_slug`.
- **Luồng nghiệp vụ chính:** Người dùng nhập họ tên, email, mật khẩu -> backend chuẩn hóa email (`trim().lower()`), kiểm tra trùng, băm mật khẩu bằng `Argon2id`, tạo `User` và `PersonalWorkspace` mặc định, đồng thời phát hành token xác minh email dùng một lần có hạn. Phản hồi đăng ký được thiết kế trung tính (`202`) để không tiết lộ email đã tồn tại.

#### `UC-PER-02` — Xác minh email bắt buộc & Khôi phục mật khẩu
- **Luồng nghiệp vụ chính:**
  1. Người dùng mở liên kết xác minh hoặc yêu cầu gửi lại email xác minh (có rate-limit chống spam); hệ thống đối chiếu `token_hash` (SHA-256), hạn sử dụng và trạng thái chưa dùng để đánh dấu `email_verified_at` một lần.
  2. Hỗ trợ luồng quên mật khẩu / đặt lại mật khẩu bằng token một lần; không ghi token thô hay mật khẩu vào log.

#### `UC-PER-03` — Đăng nhập & Khám phá/Chuyển đổi ngữ cảnh hợp lệ (Context Discovery & Switching)
- **Nguyên tắc cốt lõi:** Tài khoản `Personal` **không tự động** trở thành `Customer` hoặc nhân viên doanh nghiệp. Ngữ cảnh `Customer` chỉ xuất hiện sau khi doanh nghiệp mời email đã xác minh vào một `Project` và người dùng chấp nhận; ngữ cảnh `Employee` chỉ có khi có `Membership` đang `ACTIVE`.
- **Luồng nghiệp vụ:** Đăng nhập bằng email và mật khẩu chỉ kiểm tra `User` + `PersonalWorkspace` đang hoạt động (không cần chọn công ty) và trả cặp token cùng danh sách ngữ cảnh được phép. Khi một `User` có nhiều ngữ cảnh, request/token xác định rõ ngữ cảnh đang hoạt động và backend đối chiếu lại ở mọi API nhạy cảm.

#### `UC-PER-04` — Yêu cầu, tác vụ và trao đổi riêng tư trong `PersonalWorkspace`
- **Luồng nghiệp vụ:** Chủ sở hữu tạo, liệt kê, xem, cập nhật yêu cầu, tác vụ cá nhân và tin nhắn trong đúng `personal_workspace_id` lấy từ `PersonalActor` đã xác thực (bỏ qua mọi `user_id`/`workspace_id`/`organization_id` từ client).
- **Cô lập:** Mọi dữ liệu mặc định là **riêng tư** (`PRIVATE`); mọi truy vấn sang tài nguyên của `PersonalWorkspace` khác trả `404` để tránh tiết lộ tồn tại. Việc chia sẻ workflow hoặc tài nguyên (nếu mở rộng về sau) bắt buộc qua cơ chế cấp quyền tường minh.

#### `UC-PER-05` — Sử dụng Trợ lý AI & Kiểm soát hành động rủi ro trong Personal
- **Luồng nghiệp vụ:** Tái sử dụng lớp giao tiếp AI chung và bộ kiểm soát chính sách: làm sạch dữ liệu nhạy cảm (`sanitized_description`) trước khi đưa cho model, chỉ cấp dữ liệu thuộc `PersonalWorkspace` hiện tại, không lưu secret/token thô vào log.
- **Ranh giới an toàn:** `AgentIdentity` là danh tính dịch vụ tách biệt; mọi hành động ghi ra dịch vụ ngoài hoặc có rủi ro cao phải đi qua bước xác nhận/phê duyệt của chính chủ `PersonalWorkspace` theo policy, tuyệt đối không để model tự quyết định quyền.

#### `UC-PER-06` — Thiết kế, kiểm định 7 tầng Workflow & Chạy bền vững trên Temporal
- **Luồng nghiệp vụ:** Người dùng cá nhân tái sử dụng bộ danh mục node chuẩn an toàn, `WorkflowValidator` 7 tầng và bộ điều phối `Temporal` để tạo, validate, lưu phiên bản, publish, chạy (`WorkflowRun`), tạm dừng/tiếp tục/hủy (`pause`/`resume`/`cancel`) và theo dõi tiến độ qua `SSE` đã lọc theo `personal_workspace_id`.
- **Bất biến trên Worker:** `WorkflowRun` và các tác vụ nền (`Activities`) khóa cố định `owner_scope` lúc khởi phát, không suy luận lại từ prompt hoặc dữ liệu người dùng nhập.

#### `UC-PER-07` — Lịch sử hoạt động & Bộ nhớ tri thức cá nhân
- **Luồng nghiệp vụ:** Người dùng tra cứu lịch sử yêu cầu, lượt chạy quy trình và hoạt động trong không gian cá nhân; tìm kiếm bộ nhớ tri thức cá nhân (`MemoryItem`) gắn chặt `personal_workspace_id`. Không trả `AuditLog` nội bộ của các doanh nghiệp.

#### `UC-PER-08` — Đổi mật khẩu, thu hồi phiên, xuất dữ liệu & đóng/xóa theo Retention Policy
- **Luồng nghiệp vụ:**
  1. Đổi mật khẩu và đăng xuất/thu hồi toàn bộ phiên trên tất cả thiết bị (`refresh_token` cũ mất hiệu lực ngay).
  2. Xuất dữ liệu cá nhân (hồ sơ, `PersonalWorkspace`, yêu cầu, tác vụ, quy trình, lịch sử chạy) thuộc `personal_workspace_id`.
  3. Yêu cầu đóng/xóa không gian cá nhân theo chính sách lưu trữ (`retention policy`): thu hồi phiên tức thì, xử lý xóa/ẩn danh dữ liệu Personal thuần túy, **tuyệt đối không xóa nhầm hoặc làm hỏng dữ liệu Business/Customer** nếu cùng `User` đang tham gia tổ chức hoặc dự án doanh nghiệp.

### Sơ đồ Luồng Personal User & Chuyển ngữ cảnh Dual-Context

```mermaid
sequenceDiagram
    autonumber
    actor USER as Người dùng Cá nhân
    participant API as Vadiras Flow Backend
    participant WORKER as Temporal Worker / AI

    USER->>API: POST /api/v1/auth/personal/register (họ tên, email, mật khẩu)
    API-->>USER: 202 Accepted (tạo User + PersonalWorkspace + token xác minh; không lộ email trùng)

    USER->>API: POST /api/v1/auth/email-verification/verify (token 1 lần)
    API-->>USER: 200 OK (email_verified_at đã xác nhận)

    USER->>API: POST /api/v1/auth/personal/login
    API-->>USER: 200 OK (access/refresh scope="personal", pwid)

    USER->>API: GET /api/v1/auth/contexts
    API-->>USER: 200 OK (personal=[workspace], enterprise=[], customer_projects=[])

    USER->>API: POST /api/v1/personal/requests & POST /api/v1/personal/workflow-runs
    API->>WORKER: Khởi chạy Temporal Run (khóa cứng personal_workspace_id bất biến)
    WORKER-->>API: Phát sự kiện Outbox SSE (lọc theo pwid)

    Note over USER,API: Chỉ khi Doanh nghiệp mời & USER chấp nhận lời mời Project
    USER->>API: POST /api/v1/customer/invitations/{inv_id}/accept
    API-->>USER: 200 OK (thêm ngữ cảnh ProjectMember; giữ nguyên cô lập với Personal)
```

### Sơ đồ Kiến trúc Tái sử dụng Platform Core cho 3 Ngữ cảnh

```mermaid
flowchart LR
    LOGIN["Đăng nhập bằng Email + Mật khẩu"] --> CTX["API Context Discovery (lấy từ DB)"]
    CTX -->|"Mặc định có PersonalWorkspace"| PER["Personal Context (scope = personal, pwid)"]
    CTX -->|"Chỉ khi có Membership ACTIVE"| BIZ["Business Context (org_id, mid)"]
    CTX -->|"Chỉ khi có lời mời Project đã Accept"| CUS["Customer Context (project_id)"]

    PER --> CORE["Platform Core dùng chung (lọc bắt buộc theo scope)"]
    BIZ --> CORE
    CUS --> CORE

    subgraph CORE["Platform Core dùng chung"]
        C1["Requests & Tasks"]
        C2["Workflow DSL + 7-Stage Validator"]
        C3["Temporal Runtime + SSE Outbox"]
        C4["AI Provider + Policy/Approval Guard + Memory"]
    end
```

### Điểm cần chú ý về tái sử dụng kiến trúc Personal ↔ Business/Customer
- Theo **Giai đoạn 1** của [BACKEND_BUSINESS_CUSTOMER_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_BUSINESS_CUSTOMER_SCENARIO.md#L26) và mục **Phạm vi dữ liệu** của [BACKEND_PERSONAL_USER_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_PERSONAL_USER_SCENARIO.md#L50-L55):
  - Cả **Personal User** và **Project Customer** đều không có `Membership` tổ chức, nên dùng chung bảng `users`, `users.email_verified_at` và bảng `email_verification_tokens`.
  - Mọi tài nguyên dùng chung giữa Business/Customer và Personal phải có ràng buộc toàn vẹn ở tầng CSDL bảo đảm **đúng một chủ sở hữu hợp lệ** (tổ chức hoặc `personal_workspace`), không dùng `owner_type + owner_id` thiếu khóa ngoại.

---

## 6. Ma trận Phân quyền, Cô lập Dữ liệu & Mã phản hồi Bảo mật

| Nhóm API / Tài nguyên | Nhân viên có quyền (`EMPLOYEE`) | Nhân viên thường (`requests:read_own`) | Khách hàng dự án (`ProjectMember` ACTIVE) | Khách hàng bị gỡ / Dự án đóng | Người dùng chỉ có `PersonalWorkspace` | Khác tổ chức / Khác Workspace |
|---|---|---|---|---|---|---|
| **Business Projects / Invitations / Members** | `200`/`201` nếu có quyền quản lý; `403` nếu thiếu | `403 PERMISSION_DENIED` | `401`/`403` *(chặn nội bộ)* | `401`/`403` | `401`/`403` | `404` |
| **Customer Notifications (Invitations)** | `200` *(chỉ nếu email verified khớp)* | `200` *(chỉ nếu email verified khớp)* | `200` *(chỉ nếu email verified khớp; chưa verify trả `[]`)* | `200` *(không hiện lời mời của project đã đóng/thu hồi)* | `200` *(chỉ nếu email verified khớp)* | Chỉ thấy lời mời gửi tới email của chính mình |
| **Customer Project Workspace (`/{project_id}/...`)** | `404` *(nếu không là `ProjectMember` ACTIVE của project đó)* | `404` *(nếu không là `ProjectMember` ACTIVE)* | `200`/`201` *(chỉ trong đúng `project_id`, ẩn dữ liệu nội bộ)* | **`404 NOT_FOUND`** | **`404 NOT_FOUND`** | **`404 NOT_FOUND`** |
| **Internal Requests / Tasks / Workflows / Approvals / Audit / Metrics** | `200`/`201` *(theo tập permission)* | Chỉ `requests:read_own` / `tasks`; chặn phần admin | **`401`/`403`** *(không có `Membership` EMPLOYEE)* | **`401`/`403`** | **`401`/`403`** | `404` / `403` |
| **Personal Auth / Context / Workspace (`/personal/me`)** | `200` *(nếu dùng token Personal; `/contexts` trả các ngữ cảnh hợp lệ)* | `200` *(nếu dùng token Personal)* | `200` *(nếu có `PersonalWorkspace` & token Personal)* | `200` *(nếu có `PersonalWorkspace` & token Personal)* | `200` | **`404 NOT_FOUND`** (không đọc được workspace khác) |
| **Personal Requests / Workflows / Runtime / AI / History / Privacy** | `401`/`403` nếu dùng token Business; cần chuyển đúng token/context Personal | `401`/`403` nếu dùng token Business | `401`/`403` nếu chưa chọn context Personal | `401`/`403` nếu chưa chọn context Personal | `200`/`201` *(chỉ trong `personal_workspace_id` của chính mình)* | **`404 NOT_FOUND`** (user B bị chặn 404 mọi tài nguyên của user A) |

---

## 7. Tổng hợp Khoảng trống Hiện trạng cần triển khai

Từ phân tích 27 Use Case ở trên (`UC-INT-01..08`, `UC-B2B-01..06`, `UC-B2C-01..05`, `UC-PER-01..08`), đối chiếu với mã nguồn thực tế trên `feat/backend-platform-v1`:
1. **Đã hoàn thiện vững chắc (Nhóm 1):** Toàn bộ lõi xử lý nội bộ doanh nghiệp (10 phân hệ trong `app/modules/`, 8 bản migration `0001..0008`, `MockLLM`, `MockGitHub`, `Temporal`, `pgvector`, `Outbox SSE`, `Metrics`, `AuditLog`).
2. **Chưa triển khai trên nhánh hiện tại (Nhóm 2 & 3 — Business/Customer):** Toàn bộ 6 giai đoạn trong [BACKEND_BUSINESS_CUSTOMER_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_BUSINESS_CUSTOMER_SCENARIO.md).
3. **Chưa triển khai hoàn chỉnh (Nhóm 4 — Personal User):** Trên `origin/dev` mới có phần đầu Giai đoạn 1 (`0009_personal_workspaces` + auth đăng ký/đăng nhập/refresh/logout + `GET /personal/me` bị tắt ở `prod`), còn thiếu xác minh email, khôi phục mật khẩu, context switching và toàn bộ Giai đoạn 2 → 6 (nới lỏng `OrgScopedMixin`/`membership_id` với ràng buộc toàn vẹn, Personal Requests/Tasks, Workflows/Temporal/SSE, AI/Governance, History/Privacy).

Chi tiết kế hoạch triển khai cho từng luồng được trình bày tại:
- [BACKEND_BUSINESS_CUSTOMER_IMPLEMENTATION_PLAN.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_BUSINESS_CUSTOMER_IMPLEMENTATION_PLAN.md)
- [BACKEND_PERSONAL_USER_IMPLEMENTATION_PLAN.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_PERSONAL_USER_IMPLEMENTATION_PLAN.md)
