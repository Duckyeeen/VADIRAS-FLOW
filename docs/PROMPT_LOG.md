# Nhật ký Prompt & Lịch sử Triển khai — VADIRAS FLOW (Từ Khởi tạo Backend đến Hiện tại)

Tài liệu này tổng hợp đầy đủ lịch sử các yêu cầu (prompt), mốc thiết kế và thay đổi mã nguồn từ **giai đoạn bắt đầu xây dựng phần Backend (`2026-11-25`)** cho tới **phiên làm việc hiện tại (`2026-12-06`)**, dựa trên lịch sử Git (`git log`), các tài liệu đặc tả/phase summaries trong kho mã nguồn và nhật ký hội thoại phiên hiện tại.

---

## 1. Dòng thời gian Tổng hợp từ Khởi tạo Backend (`2026-11-25` → `2026-12-06`)

### Mốc 1 (`2026-11-25` → `2026-11-27`) — Khởi tạo & Đặc tả Kiến trúc Backend v0/v1
- **Commits tham chiếu:** `1586a71`, `7d03009`, `e5259e3`, `92a0ecd`, `0604c7e`, `7d70e78`, `0c16c11`, `b7c2d79`, `0a584c7`, `f054365`, `141660d`, `da2063f`
- **Nguồn prompt / đặc tả:**
  - [Antigravity_Master_Prompt_Vadiras_Flow_BE.md](file:///c:/GitHub/VADIRAS-FLOW/docs/Antigravity_Master_Prompt_Vadiras_Flow_BE.md) — Master Prompt định nghĩa vai trò kiến trúc sư & 15 nguyên tắc bất biến (AI không tự thực thi code sinh ra, không tự cấp quyền/phê duyệt, Temporal cho điều phối bền vững, PostgreSQL + pgvector, provider AI trừu tượng với Mock trước, tách biệt Customer/Internal theo organization).
  - [Vadiras_Flow_Backend_Technical_Spec_v1.md](file:///c:/GitHub/VADIRAS-FLOW/docs/Vadiras_Flow_Backend_Technical_Spec_v1.md) & [BACKEND_IMPLEMENTATION_PLAN.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_IMPLEMENTATION_PLAN.md).
  - [legacy_workflow_blueprint_v0.json](file:///c:/GitHub/VADIRAS-FLOW/docs/legacy_workflow_blueprint_v0.json) — Hợp đồng quy trình 7 bước v0 và bộ dataset tri thức ban đầu (12 tài liệu KB, 15 historical tickets), kèm yêu cầu chuẩn hóa chú thích mã nguồn sang tiếng Việt (`0c16c11`) và thêm test AI mock (`0a584c7`).

### Mốc 2 (`2026-11-28`) — Xây dựng Backend Platform v1 (Giai đoạn 0 → 11)
- **Commits tham chiếu:** `4dbf46d`, `74b3cef`, `870781c`, `6573421`, `483732f`, `e05c7bc`, `fb1c3e1`, `319446c`
- **Tài liệu tổng kết từng giai đoạn:** [phase_summaries/README.md](file:///c:/GitHub/VADIRAS-FLOW/docs/phase_summaries/README.md) (`phase_01_audit_and_plan.md` → `phase_11_docker_e2e_and_runbook.md`) & [DEMO_RUNBOOK.md](file:///c:/GitHub/VADIRAS-FLOW/docs/DEMO_RUNBOOK.md).
- **Nội dung trọng tâm:**
  1. Dựng nền tảng FastAPI, SQLAlchemy async, Alembic migrations `0001`–`0008`, RBAC theo tổ chức & phòng ban (`4dbf46d`).
  2. Hệ thống 9 trợ lý AI chuyên trách có giới hạn vòng chạy, ngôn ngữ quy trình Workflow DSL 12 loại bước chuẩn + bộ kiểm định 7 tầng (`74b3cef`).
  3. Bộ máy Chính sách (`PolicyEngine`), cơ chế Phê duyệt ràng buộc 7 yếu tố (HITL + SoD chống tự duyệt), `ToolBroker` và `Temporal` runtime (`870781c`).
  4. Kết nối GitHub App + chế độ giả lập, Webhook, bộ xác minh đối chiếu ngược (`Verification Engine`), Nhật ký kiểm toán chỉ thêm mới (`Audit Log`), Bộ nhớ ngữ nghĩa `pgvector`, SSE Outbox và Analytics Metrics (`6573421`).
  5. Đóng gói Docker Compose 6 dịch vụ, bộ 74 kiểm thử tích hợp/đơn vị và tài liệu README/Runbook tiếng Việt (`483732f`, `e05c7bc`).

### Mốc 3 (`2026-11-29`) — Chuẩn hóa Dataset AI tiếng Việt, Review Bảo mật AI & Thin UI
- **Commits tham chiếu:** `814c567`, `698f891`, `3171e85`, `f737927`, `51c5a98`, `55be90a`, `67fa6e1`
- **Tài liệu tham chiếu:** [SECURITY_REVIEW_AI.md](file:///c:/GitHub/VADIRAS-FLOW/docs/SECURITY_REVIEW_AI.md)
- **Nội dung trọng tâm:** Chuẩn hóa dataset 30 ca có dấu tiếng Việt, benchmark AI, tách `app/adapters` giữ tương thích ngược v0, seed bộ tri thức/workflow/SLA mặc định và dựng Thin UI 3 trang đầu tiên.

### Mốc 4 (`2026-11-30` → `2026-12-03`) — Tách biệt 3 Không gian (Business / Customer Project / Personal) & Mã đăng nhập Nhân viên
- **Commits tham chiếu:** `2aaae18`, `8465c9b`, `6788b68`, `223bf6c`, `3766c62`, `f66f68b`, `339383e`, `b560d0e`, `138799c`, `21ce0fc`, `25b853d`, `91336e3`, `4e24cee`, `10ae4e0`
- **Tài liệu kịch bản & phân tích nghiệp vụ:**
  - [PLATFORM_USE_CASE_ANALYSIS.md](file:///c:/GitHub/VADIRAS-FLOW/docs/PLATFORM_USE_CASE_ANALYSIS.md)
  - [BACKEND_BUSINESS_CUSTOMER_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_BUSINESS_CUSTOMER_SCENARIO.md) & [BACKEND_BUSINESS_CUSTOMER_IMPLEMENTATION_PLAN.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_BUSINESS_CUSTOMER_IMPLEMENTATION_PLAN.md)
  - [BACKEND_PERSONAL_USER_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_PERSONAL_USER_SCENARIO.md) & [BACKEND_PERSONAL_USER_IMPLEMENTATION_PLAN.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BACKEND_PERSONAL_USER_IMPLEMENTATION_PLAN.md)
  - [PERSONAL_ACCOUNT.md](file:///c:/GitHub/VADIRAS-FLOW/docs/PERSONAL_ACCOUNT.md)
- **Nội dung trọng tâm:** Tách quyền Khách hàng từ `customer_account_ref` sang `Project / ProjectMember / ProjectInvitation` (migration `0010`–`0011`), thêm xác minh email & khôi phục mật khẩu, thêm Không gian Cá nhân (`PersonalWorkspace`, migration `0009`), thêm mã đăng nhập nhân viên dạng `<ORG>-<DEPT>-<EMP>` (ví dụ `VDR-E-0002`, migration `0012`), Mailpit cho email cục bộ và giao diện React Vite + Tailwind 4.1.

### Mốc 5 (`2026-12-05`) — Dữ liệu Sống toàn Cổng, 3 Công ty Demo & Đặc tả Tái thiết kế UI/UX
- **Commits tham chiếu:** `1d83fec`, `263a6e6`, `2973e35`, `0ce4d6c`
- **Tài liệu bàn giao & thiết kế:**
  - [DEMO_COMPANIES.md](file:///c:/GitHub/VADIRAS-FLOW/docs/DEMO_COMPANIES.md) (mô tả 3 công ty: Sao Việt, Hải Âu, An Phát)
  - [FRONTEND_HANDOVER_BUSINESS_CUSTOMER_PERSONAL.md](file:///c:/GitHub/VADIRAS-FLOW/docs/FRONTEND_HANDOVER_BUSINESS_CUSTOMER_PERSONAL.md)
  - [UI_UX_REDESIGN_SPEC.md](file:///c:/GitHub/VADIRAS-FLOW/docs/UI_docs/UI_UX_REDESIGN_SPEC.md), [FRONTEND_ADJUSTMENT_REQUEST.md](file:///c:/GitHub/VADIRAS-FLOW/docs/UI_docs/FRONTEND_ADJUSTMENT_REQUEST.md), [UI_FEATURES_BUSINESS.md](file:///c:/GitHub/VADIRAS-FLOW/docs/UI_docs/UI_FEATURES_BUSINESS.md), [UI_FEATURES_CUSTOMER.md](file:///c:/GitHub/VADIRAS-FLOW/docs/UI_docs/UI_FEATURES_CUSTOMER.md), [UI_FEATURES_PERSONAL.md](file:///c:/GitHub/VADIRAS-FLOW/docs/UI_docs/UI_FEATURES_PERSONAL.md)

---

## 2. Nhật ký Prompt Chi tiết Phiên Làm việc Hiện tại (`2026-12-06`)

Dưới đây là toàn bộ **9 prompt nguyên văn** từ người dùng trong phiên ngày `2026-12-06` cùng hành động thực thi và kết quả kiểm chứng tương ứng:

| # | Thời gian (UTC+7) | Nguyên văn Prompt của Người dùng | Hành động & Đầu ra Đã Thực hiện |
|---:|:---|:---|:---|
| **1** | `12:26:50` | *"chạy toàn bộ dự án và kiểm tra xem có vấn đề gì cần xử lý không, chạy trên kịch bản đã có trong hệ thống"* | Khởi tạo CSDL kiểm thử cục bộ, chạy migration `0001`–`0012`, nạp seed mẫu & 3 công ty demo, khởi chạy backend `uvicorn` + outbox + frontend `vite`, kiểm tra `pytest` và phát hiện các lỗi cấu hình/hợp đồng (`seed_demo_companies.py` fallback URL, hợp đồng `personal.ts`, lỗi SVG console Landing). |
| **2** | `12:40:52` | *"chạy test tất cả kịch bản và tính năng trên UI từ landing page cho tới các loại người dùng khác nhau sẽ sử dụng hệ thống như thế nào và quy trình tự động của AI có chạy được chính xác không, output có ra đúng không"* | Chạy kiểm thử toàn trình bằng trình duyệt thật từ Landing Page tới Enterprise Admin/Worker, Customer Portal và Personal Workspace; phát hiện lỗi F5 reload gây bão `401` refresh token, `OPTIONS 400` trên SSE `Last-Event-ID`, thiếu nhận diện prompt injection tiếng Việt và lộ thông tin kỹ thuật backend trên UI. |
| **3** | `12:51:46` | *"@[Quote] có và thực hiện kèm yêu cầu test tính năng trên UI"* *(đồng ý sửa các lỗi hợp đồng FE→BE `personal.ts`, nối API thật `PersonalWorkspaceScreen.tsx` & `/personal/privacy`, sửa lỗi SVG Landing và fallback `seed_demo_companies.py`)* | Sửa hợp đồng `personal.ts`, hoàn thiện `PersonalWorkspaceScreen.tsx` & `/personal/privacy`, sửa lỗi `HeroSection.tsx`, sửa fallback `get_settings().database_url` trong `seed_demo_companies.py` và kiểm chứng lại trên trình duyệt. |
| **4** | `13:27:16` | *"dựa trên memory về những kịch bản đã có, hãy cập nhật lại và tạo cho tôi 1 kịch bản bao gồm: 1 công ty công nghệ giả lập tầm trung, 1-2 công ty khách hàng, 3 người dùng cá nhân, danh sách nhân sự của các phòng ban trong công ty đó, kịch bản giữa doanh nghiệp và khách hàng cần sử lý sự cố, hỗ trợ kỹ thuật cho khách hàng, xử lý khiếu nại và phản hồi, tiếp nhận khách hàng và yêu cầu mới (...), kịch bản giữa các phòng ban trong doanh nghiệp (...). LƯU Ý: điểm quan trọng trong toàn bộ là phải làm ra được điểm mạnh của nền tảng là tự động hóa các quy trình chứ không phải làm thủ công..."* | Khởi tạo [MASTER_AUTOMATION_SCENARIO.md](file:///c:/GitHub/VADIRAS-FLOW/docs/MASTER_AUTOMATION_SCENARIO.md) với **Công ty TNHH Phần mềm Sao Việt**, 8 phòng ban, 19 nhân sự nội bộ + 2 công ty khách hàng (*Bình Minh Logistics*, *Đông Dương Retail*) + 3 người dùng cá nhân + các luồng tự động hóa AI (khách hàng ↔ doanh nghiệp, liên phòng ban, cá nhân) và bảng so sánh thủ công vs tự động hóa. |
| **5** | `13:39:03` | *"trang yêu cầu và tác vụ cá nhân cần thiết kế lại thành một hệ thống trực quan hóa thay vì chỉ tạo và bấm vào các ô một cachs đơn giản như vậy... nghiêm cấm hiển thị các nội dun liên quan đến code, hàm, log, mã hóa, title database,... lên tất cả các trang của mọi loại người dùng từ doanh nghiệp, khách hàng hay cá nhân..."* *(kèm ảnh chụp hộp kỹ thuật 11 bước & `403 PERSONAL_NODE_FORBIDDEN`)* | Thiết kế lại hoàn toàn giao diện trực quan bằng [VisualPipelineCanvas.tsx](file:///c:/GitHub/VADIRAS-FLOW/frontend/src/components/automation/VisualPipelineCanvas.tsx) + [humanize.ts](file:///c:/GitHub/VADIRAS-FLOW/frontend/src/lib/humanize.ts); loại bỏ hộp `"11 loại bước an toàn / CONNECTOR_ACTION"` ở Cá nhân; thay JSON dump/hash/API path/`Temporal`/`pgvector` ở toàn bộ Enterprise, Customer, Personal, Auth, Shell bằng tiếng Việt nghiệp vụ; sửa triệt để bão `401` F5 (`client.ts` + `WorkspaceContext.tsx`), CORS `Last-Event-ID` (`app/main.py`), và prompt injection tiếng Việt (`app/modules/requests/intake.py`). |
| **6** | `14:21:16` | *"thêm tên cho các nhân sự, cấu trúc khi xem hồ sơ yêu cầu là tên nhân sự ở phòng ban nào"* | Cập nhật tên nhân sự tiếng Việt thực tế trong [demo_seed.py](file:///c:/GitHub/VADIRAS-FLOW/data/seeds/demo_seed.py) và [fixtures.ts](file:///c:/GitHub/VADIRAS-FLOW/frontend/src/data/fixtures.ts); bổ sung trường `requester_name`, `requester_department_name`, `requester_login_code`, `department_name` trong [schemas.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/requests/schemas.py) & [service.py](file:///c:/GitHub/VADIRAS-FLOW/app/modules/requests/service.py); hiển thị cấu trúc `Tên nhân sự — Phòng ban` tại [RequestsScreen.tsx](file:///c:/GitHub/VADIRAS-FLOW/frontend/src/screens/enterprise/RequestsScreen.tsx) & [AppShell.tsx](file:///c:/GitHub/VADIRAS-FLOW/frontend/src/components/shell/AppShell.tsx). |
| **7** | `14:53:48` | *"kiểm tra out put của các AI tự hóa quy trình trong kịch bản và đánh giá công tâm. chạy lại test toàn bộ và chụp màn hình từng phần liên quan theo doanh nghiệp trong kịch bản, tổng hợp và thuyết minh cho từng hành động để tạo một tài liệu (docs, pdf...), phải có giới thiệu doanh nghiệp nào, làm gì, có những phòng ban nào và phòng ban đó có ai làm gì, yêu cầu chính xác là gì..."* | Thu thập đầu ra AI thực tế của toàn bộ 6 yêu cầu Sao Việt (`REQ-SV-0001`..`REQ-SV-0006`) + Personal qua API; chạy trình duyệt thực tế chụp 9 ảnh từng bước (`docs/report_images/01_*.png`..`09_*.png`); xuất báo cáo minh bạch kèm chấm điểm công tâm `6.9/10` ra [BAO_CAO_KIEM_THU_AI_SAOVIET_TECH.md](file:///c:/GitHub/VADIRAS-FLOW/docs/BAO_CAO_KIEM_THU_AI_SAOVIET_TECH.md) và [BAO_CAO_KIEM_THU_AI_SAOVIET_TECH.pdf](file:///c:/GitHub/VADIRAS-FLOW/docs/BAO_CAO_KIEM_THU_AI_SAOVIET_TECH.pdf). |
| **8** | `15:26:08` | *"khởi tạo file về prompt log từ khi vừa bắt đầu phần Backend cho đến bây giờ. khởi tạo blueprint cho quy trình của dự án theo từng phần quy trình của từng phòng ban hay vai trò người dùng. commit từng phần cập nhật theo tính năng, loại file hoặc loại cập nhật chi tiết, rõ ràng và tổng quát, không cần push"* | Tạo [PROMPT_LOG.md](file:///c:/GitHub/VADIRAS-FLOW/docs/PROMPT_LOG.md), tạo [WORKFLOW_BLUEPRINT_BY_ROLE_AND_DEPARTMENT.md](file:///c:/GitHub/VADIRAS-FLOW/docs/WORKFLOW_BLUEPRINT_BY_ROLE_AND_DEPARTMENT.md) và chia toàn bộ cập nhật thành các commit cục bộ rõ ràng theo từng tính năng/nhóm tài liệu (không push). |
