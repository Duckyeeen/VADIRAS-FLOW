# VADIRAS FLOW — TỔNG HỢP TÍNH NĂNG UI PHÂN HỆ BUSINESS (ENTERPRISE)

> **Phạm vi tài liệu:** Tổng hợp trung thực toàn bộ màn hình, chức năng, phân quyền, trạng thái và điểm nối API đang có trong mã nguồn UI hiện tại tại `FrontEnd/vadiras-flow-frontend/src/`.  
> **JWT Scope:** `enterprise` (Ngữ cảnh mặc định: `VDR · VADIRAS Demo` — Tổ chức doanh nghiệp).

---

## 1. Tổng quan Phân hệ Business (Enterprise)

Phân hệ **Business (`scope === 'enterprise'`)** phục vụ vận hành nội bộ doanh nghiệp, điều phối quy trình tự động hóa trên Temporal, phê duyệt rủi ro 7 yếu tố, giám sát 9 trợ lý AI và kiểm toán bất biến.

### 1.1. Vai trò & Phân quyền RBAC trên UI
- **5 vai trò doanh nghiệp (`EnterpriseRole`):** `admin`, `department_manager`, `security_auditor`, `worker`, `employee`.
- **Bộ chuyển vai trò kiểm thử trên Topbar (Profile Menu):**
  - `Trưởng phòng / Admin` (`VDR-E-0002` — sở hữu đầy đủ 16 quyền `Permission`).
  - `Kiểm toán Bảo mật` (`VDR-C-0003` — quyền đọc & kiểm toán `audit:read`, `approvals:decide`, không có quyền tạo yêu cầu, sửa/ban hành quy trình hay thao tác đầu việc).
- **16 quyền kiểm soát giao diện (`Permission`):**
  - `departments:read`, `users:read`, `requests:create`, `requests:read_own`, `requests:read_all`, `requests:update`, `tasks:read`, `tasks:manage`, `workflows:manage`, `approvals:decide`, `audit:read`, `projects:read`, `projects:manage`, `memory:read`, `memory:promote`, `connectors:read`.

---

## 2. Khung Ứng dụng & Điều hướng (`AppShell.tsx`)

### 2.1. Thanh điều hướng bên trái (Sidebar)
- **Trạng thái:** Thu gọn `72px`, tự động mở rộng `248px` khi hover hoặc ghim cố định (`Pin` / `PinOff`); có Mobile Drawer trên màn hình nhỏ (`< lg`).
- **4 nhóm điều hướng Enterprise (12 tuyến đường):**
  1. **VẬN HÀNH:** `Bảng điều khiển` (`dashboard`), `Yêu cầu` (`requests`), `Đầu việc` (`tasks`).
  2. **TỰ ĐỘNG HÓA:** `Quy trình` (`workflows`), `Xưởng thiết kế` (`builder`), `Lượt thực thi` (`run-detail`), `Phê duyệt` (`approvals`, kèm badge đếm số mục `PENDING`), `Trung tâm AI` (`ai-center`).
  3. **HỆ THỐNG:** `Kho tri thức` (`memory`), `Kết nối` (`connectors`), `Kiểm toán` (`audit`, chỉ hiển thị khi `hasPermission('audit:read')`).
  4. **TỔ CHỨC:** `Thành viên & Phòng ban` (`organization`).
- **Footer Sidebar:** Nút `Cài đặt tài khoản` (hiện Toast thông báo) và thông tin người dùng đang đăng nhập (`full_name`, `login_code`).

### 2.2. Thanh trên cùng (Topbar)
- **Breadcrumb động:** Hiển thị `VADIRAS FLOW / <Nhóm> / <Trang>` (riêng `run-detail` hiển thị thêm mã lượt chạy `RUN-...`).
- **Tìm kiếm Kho tri thức (`⌘K`):** Ô tìm kiếm nhanh, khi submit điều hướng sang `Kho tri thức` (`memory`) và hiện Toast.
- **Chuông thông báo tổng hợp (GAP-011):** Tổng hợp số mục đang chờ phê duyệt (`PENDING`) + đầu việc đang mở (`OPEN`), mở popover xem nhanh tối đa 2 mục mỗi loại và bấm nhảy thẳng sang màn `Phê duyệt` hoặc `Đầu việc`.
- **Bộ chuyển ngữ cảnh (3 JWT Scopes):** Chuyển đổi tức thì giữa `Enterprise (VDR)`, `Customer Portal (PRJ-ACME-01)` và `Personal Workspace (Minh Anh)`.
- **Menu hồ sơ & Chuyển vai trò kiểm thử RBAC:** Chuyển qua lại giữa `Trưởng phòng / Admin` và `Kiểm toán Bảo mật`.

### 2.3. Hệ thống giao diện & Thông báo
- **Design System:** Bento Grid + Modular Panel Layout + Refined Minimalism; màu thương hiệu Olive (`#65734B`) / Sage (`#A6AD87`) / Lime (`#D5DF85`) kết hợp 5 màu ngữ nghĩa (`Blue #647FCE`, `Teal #3C9A7B`, `Amber #D6A044`, `Coral #D56A62`, `Violet #8B78C5`).
- **Toast Notifications (`ToastContainer`):** Thông báo góc màn hình cho mọi thao tác nghiệp vụ (`success`, `error`, `warning`, `info`), tự đóng sau 4,2 giây hoặc bấm đóng thủ công.

---

## 3. Chi tiết 12 Màn hình Chức năng Business

### 3.1. Bảng điều khiển (`DashboardScreen.tsx`)
Bố cục **Bento Grid 4 hàng** kèm 3 bộ lọc đầu trang (`7 ngày / 30 ngày / 90 ngày`, `Phòng ban`, `Loại yêu cầu`):
- **Hàng 1 — 4 KPI `MetricCard` (hiển thị tử/mẫu số thực, không giả lập tăng trưởng):**
  - `Tổng yêu cầu` (Blue) & số đã giải quyết.
  - `Đã xác minh` (Teal) kèm tỷ lệ phần trăm và `numerator/denominator VERIFIED`.
  - `Tỷ lệ chạy hoàn thành` (Olive) kèm số lượt chạy hoàn tất.
  - `Tuân thủ SLA` (Teal) kèm số lượng đạt cam kết.
- **Hàng 2 — Phân tích vận hành (7 : 5):**
  - `Khối lượng phòng ban`: Biểu đồ thanh ngang phân tầng 3 màu (`Số yêu cầu` Blue, `Đầu việc mở` Amber, `Hoàn thành` Teal), lọc trực tiếp theo bộ lọc phòng ban và có link sang `Quản lý yêu cầu`.
  - `Tình trạng SLA`: Biểu đồ Donut 4 phân đoạn (`Đạt đúng hạn MET`, `Trong hạn ON_TRACK`, `Sắp quá hạn WARNING`, `Quá hạn BREACHED`) kèm chú thích số lượng từng nhóm.
- **Hàng 3 — Điều phối thực thi & Hàng đợi xử lý (6 : 3 : 3):**
  - `Lượt thực thi gần đây` (`DataTableCard`): 5 lượt chạy mới nhất, bấm dòng để mở `Chi tiết lượt thực thi`.
  - `Chờ phê duyệt` (`ActivityCard` Amber): Hiển thị tối đa 2 hồ sơ `PENDING` với mức rủi ro và đếm ngược SLA; bấm mở thẳng hồ sơ phê duyệt.
  - `Đầu việc cần xử lý` (`ActivityCard` Blue): Thanh phân bổ 3 đoạn (`Đang mở`, `Đang xử lý`, `Bị vướng mắc`) và link tới `Hàng đợi đầu việc`.
- **Hàng 4 — Hiệu suất AI, Chi phí & Kết nối (5 : 3 : 4):**
  - `Hiệu suất AI` (Violet): Gắn nhãn trung thực `Toàn thời gian · Toàn tổ chức`, hiển thị 4 chỉ số (`Tổng lượt chạy AI`, `Tổng tác vụ AI`, `Tỷ lệ thành công`, `Tỷ lệ thất bại`) và link sang `Trung tâm AI`.
  - `Chi phí AI` (Violet — khớp `GET /api/v1/metrics/cost`): Hiển thị `total_llm_calls`, tách bạch 3 nguồn `ACTUAL`, `ESTIMATED`, `UNKNOWN` kèm giá trị USD và dòng `cost_disclosure` giải thích chi phí ước tính nội bộ.
  - `Trạng thái kết nối` (Teal): Chỉ hiển thị kết nối thực **GitHub Enterprise**, có nút `Kiểm tra đồng bộ` giả lập đồng bộ webhook HMAC-SHA256.

### 3.2. Quản lý yêu cầu (`RequestsScreen.tsx`)
- **Tạo yêu cầu mới (`hasPermission('requests:create')`):** Modal tạo yêu cầu gồm Tiêu đề, Loại (`CHANGE`, `INCIDENT`, `SERVICE_REQUEST`, `ONBOARDING`, `INTERNAL_TASK`), Ưu tiên (`P1–P3`), Mô tả; tự động gắn `Idempotency-Key` và đánh dấu đã lọc PII đầu vào.
- **Bộ lọc đa chiều:** Lọc theo trạng thái (`Tất cả`, `Đang mở`, `Đang xử lý`, `Cần làm rõ`, `Đã giải quyết`), phòng ban và mức ưu tiên (`P1`, `P2`, `P3`).
- **Master–Detail (8 : 4):**
  - Bảng danh sách yêu cầu với tên tối đa 2 dòng, mã `REQ-...`, phòng ban, ưu tiên, trạng thái/kết quả xác minh, hạn SLA (đổi đỏ khi khẩn cấp).
  - Panel chi tiết bên phải: Thông tin tổng quan, link mở `Lượt chạy liên kết`, dải xác nhận bộ lọc bảo mật đầu vào (đã lọc PII tự động), 2 nút hành động (`Phân tích AI` — gọi `POST /api/v1/requests/{id}/analyze`, `Đề xuất quy trình` — mở `Workflow Builder`), và 2 tab: `Trao đổi` (phân biệt `Hiển thị khách hàng` vs `Chỉ nội bộ`) & `Kết quả xác minh` (`business_outcome`).

### 3.3. Hàng đợi đầu việc nhân sự (`TasksScreen.tsx`)
- **Bộ lọc:** Lọc theo trạng thái (`Tất cả`, `Đang mở`, `Đang xử lý`, `Bị vướng`, `Hoàn tất`) và tìm kiếm theo mã yêu cầu / tiêu đề.
- **Master–Detail (4 : 8):**
  - Danh sách card đầu việc: Mã `TSK-...`, ưu tiên, SLA còn lại, trạng thái và nút thao tác nhanh `Nhận việc` (nếu đang `OPEN` và có quyền `tasks:manage`).
  - Panel chi tiết 3 tầng:
    1. Tóm tắt đầu việc, phòng ban, link tới `Yêu cầu gốc` và `Lượt thực thi`.
    2. `Hướng dẫn thực hiện` theo từng bước đánh số + Accordion `Thông tin kỹ thuật đầu việc` (`Node ID`, `Workflow Run`, SLA).
    3. Thanh hành động dính dưới cùng (`canManage && status !== 'COMPLETED'`): Nhập `Ghi chú kết quả hoàn tất` (bắt buộc ≥ 3 ký tự) + `Liên kết bằng chứng` (tùy chọn) để bấm `Hoàn tất đầu việc` (gửi tín hiệu Temporal), hoặc bấm `Báo vướng mắc` mở modal bắt buộc nhập lý do chuyển trạng thái `BLOCKED`.

### 3.4. Danh sách quy trình (`WorkflowListScreen.tsx`)
- **Tạo mới:** Nút `Tạo quy trình mới` (`canManage`) điều hướng sang `Xưởng thiết kế`.
- **Modular 2-Panel (8 : 4):**
  - Bảng quy trình (`DataTableCard`): Lọc theo 5 loại yêu cầu + ô tìm kiếm tên/mã; cột tên giới hạn tối đa 2 dòng kèm tooltip đầy đủ; hiển thị phiên bản mới nhất (`Đã ban hành`, `Bản nháp`, `Hợp lệ`).
  - Thao tác rõ ràng: Chỉ cho phép khởi chạy bản `PUBLISHED` với nhãn chính xác phiên bản (ví dụ `Chạy v1`); quy trình chưa có bản ban hành chỉ hiển thị `Mở Studio`; menu ba chấm (`...`) chứa thao tác phụ (`Mở Studio`, `Xem lịch sử phiên bản`).
  - Panel `Chi tiết phiên bản` bên phải: Hiển thị từng card phiên bản (điểm kiểm định, ngày cập nhật/ban hành, mã băm `SHA-256` kèm nút sao chép), các nút theo trạng thái (`Tạo bản mới` / `Chạy v{n}` cho bản đã ban hành; `Chỉnh sửa` / `Ban hành` kèm `ConfirmDialog` khóa bất biến cho bản nháp) và chú thích khóa bất biến bằng SHA-256.

### 3.5. Xưởng thiết kế quy trình (`WorkflowBuilderScreen.tsx` & `NodeLibrary.tsx`)
- **Bố cục 3 Panel độc lập (giữ nguyên toàn vẹn Canvas kéo-thả, không tách Bento):**
  - **Toolbar 3 vùng:** Trái (nút quay lại danh sách, tên quy trình, badge `Bản nháp` `v2`); Giữa (Undo, Redo, Zoom −/+, Vừa màn hình, Tự động căn); Phải (`Lưu nháp`, `Kiểm định` mở tab kết quả kiểm định, `Ban hành` mở hộp thoại xác nhận khóa v2 bằng SHA-256).
  - **Panel trái — Thư viện bước (`NodeLibrary.tsx`, có nút thu gọn/mở rộng):**
    - Thanh tìm kiếm bước (hỗ trợ tìm tiếng Việt không dấu).
    - **12 loại node chuẩn** xếp dạng **lưới 3 cột Icon Grid** chia 4 nhóm có thể thu gọn:
      - *ĐIỀU KHIỂN:* `TRIGGER` (Khởi phát), `CONDITION` (Rẽ nhánh), `END` (Kết thúc).
      - *TRÍ TUỆ AI:* `CLASSIFY` (Phân loại), `AI_ANALYSIS` (Phân tích AI), `AGENT_TASK` (Tác vụ AI).
      - *CON NGƯỜI & QUẢN TRỊ:* `HUMAN_TASK` (Đầu việc), `APPROVAL` (Phê duyệt), `NOTIFICATION` (Thông báo).
      - *TÍCH HỢP & XÁC MINH:* `CONNECTOR_ACTION` (Kết nối), `WAIT_EVENT` (Chờ sự kiện), `VERIFICATION` (Kiểm chứng).
    - Hỗ trợ kéo-thả trực tiếp lên Canvas hoặc bấm vào icon để chèn bước mới.
  - **Panel giữa — Canvas (`@xyflow/react`):** Kéo-thả, kết nối cạnh `smoothstep`, nền chấm, `MiniMap`, badge hiển thị ràng buộc `<n>/30 bước · Thử lại ≤ 3 · Song song ≤ 4`.
  - **Panel phải — Inspector (2 tab tách biệt, có nút thu gọn/mở rộng):**
    - Tab `Cấu hình bước`: Hiển thị loại bước, `node_id` (chỉ đọc), chỉnh sửa `Tên hiển thị`, chỉnh sửa động từng tham số trong `config`, và nút xóa bước cùng các cạnh liên kết.
    - Tab `Kết quả kiểm định`: Hiển thị trạng thái `Đạt 7/7 tiêu chí` và danh sách chi tiết 7 giai đoạn (`STRUCTURAL`, `DATAFLOW`, `CAPABILITY`, `PERMISSION`, `POLICY_RISK`, `RESOURCE`, `VERIFICATION`).

### 3.6. Chi tiết lượt thực thi (`ExecutionDetailScreen.tsx`)
Tổ chức thành **6 Modular Panels**:
1. **Thông tin lượt chạy & Điều khiển Temporal:** Mã `RUN-...`, tên quy trình, badge trạng thái chạy (`WAITING_APPROVAL`, `PAUSED`, `COMPLETED`, `CANCELLED`, `FAILED`, `RUNNING`), **`SseStatusPill` 4 trạng thái thực** (`Đang kết nối`, `Đang cập nhật`, `Đang kết nối lại`, `Mất kết nối`), liên kết yêu cầu gốc, và các nút điều khiển theo trạng thái + RBAC (`Tạm dừng`, `Tiếp tục`, `Lập phương án lại (x/2)` kèm modal nhập lý do, `Hủy lượt chạy` kèm `ConfirmDialog`).
2. **Tiến trình workflow 7 bước:** Hiển thị `Đang ở bước X/7` kèm đếm số bước hoàn thành/đang chờ; 7 card bước bấm vào để xem thông tin `node_id` & trạng thái.
3. **Luồng sự kiện trực tiếp:** Chuyển đổi giữa tab `Sự kiện` (timeline theo thời gian thực) và tab `Lập phương án (x/2)` (theo dõi lịch sử Replan).
4. **Bằng chứng thực thi:** Liệt kê từng bằng chứng với tên, mã yêu cầu, phân loại hiển thị (`CUSTOMER_VISIBLE` vs `INTERNAL_ONLY`), mã băm `SHA-256` và trạng thái `Đã xác minh`.
5. **Phê duyệt liên quan:** Card nổi bật viền Amber khi lượt chạy có phê duyệt đang chờ (`APR-0042`), hiển thị tài nguyên tác động, thẩm quyền duyệt, đồng hồ đếm ngược và nút `Mở hồ sơ phê duyệt`.
6. **Thông tin kỹ thuật lượt chạy (`ExpandablePanel` đóng mặc định):** Temporal Run ID, Workflow Version, Idempotency-Key, Replan Count, Correlation ID (có nút sao chép).

### 3.7. Trung tâm phê duyệt (`ApprovalCenterScreen.tsx`)
Gồm 2 chế độ chuyển đổi ở header:
- **Chế độ 1 — Hàng đợi phê duyệt:**
  - Bộ lọc: Trạng thái (`Chờ duyệt`, `Đã duyệt`, `Từ chối`, `Hết hạn`), ô lọc mã yêu cầu, checkbox `Chỉ hiện mục tôi có thể duyệt`.
  - Master–Detail (4 : 8):
    - Cột trái: Danh sách hồ sơ kèm mức rủi ro, đếm ngược, cảnh báo `Không thể tự duyệt` (SoD) hoặc `Cần đúng vai trò`.
    - Cột phải 3 tầng:
      - *Tầng 1:* Thông tin nghiệp vụ, tài nguyên tác động, link tới yêu cầu liên quan và dải kiểm tra **Separation of Duties** (chặn người tạo yêu cầu tự phê duyệt hoặc người không đủ vai trò).
      - *Tầng 2:* 2 `ExpandablePanel` đóng mặc định — `Kiểm tra ràng buộc phê duyệt – 7/7 đạt – 0 lỗi` (hiển thị Status, Expiration, Workflow Version, Node ID, Action, Resource Scope, Policy Version, Parameter Hash SHA-256 có nút sao chép) và `Tham số thực thi (JSON)` (chỉ đọc, có nút sao chép).
      - *Tầng 3 (Sticky Decision Bar):* Nhập `Lý do quyết định` bắt buộc (≥ 3 ký tự), nút `Từ chối` / `Phê duyệt` kèm `ConfirmDialog`; quyết định được lưu kèm người ký và tự động ghi một bản ghi mới vào `AuditLogs`.
- **Chế độ 2 — Kiểm tra chính sách (`POST /api/v1/governance/evaluate`):**
  - Nhập `action` và `resource_scope`, chạy thử đánh giá: từ chối (`DENY` — `CRITICAL`) nếu phạm vi chứa wildcard (`*`), hoặc trả `REQUIRE_APPROVAL` kèm vai trò yêu cầu và `policy_version`.

### 3.8. Trung tâm AI (`AiCenterScreen.tsx`)
- **4 KPI Card:** `Tổng lượt chạy AI` (108), `Tổng tác vụ AI` (54), `Tỷ lệ thành công` (94,4%), `Tỷ lệ thất bại` (5,6%).
- **Nhãn minh bạch:** `Toàn thời gian · Toàn tổ chức` và giới hạn thực thi `Giới hạn: 2 vòng · Song song ≤ 4`.
- **Bảng hiệu suất 9 vai trò trợ lý AI (`GET /metrics/agents`, chỉ đọc):** Chọn từng vai trò để xem chi tiết bên phải (lượt chạy, tác vụ, tỷ lệ đạt/lỗi, chế độ nhà cung cấp, quyền mặc định `Chỉ đọc (READ)` và kiểm soát đầu ra `JSON Schema nghiêm ngặt`).
- **Khối Chi phí AI (`GET /metrics/cost`):** Tách `ACTUAL`, `ESTIMATED`, `UNKNOWN` kèm `cost_disclosure`.

### 3.9. Trung tâm kiểm toán (`AuditCenterScreen.tsx`)
- **Nhãn bảo vệ:** `Chỉ đọc · Append-only` (yêu cầu quyền `audit:read`).
- **3 KPI tuân thủ:** `Chờ phê duyệt bảo mật`, `Tỷ lệ lỗi xác minh`, `SLA quá hạn`.
- **5 bộ lọc khớp Backend `/audit-logs`:** Hành động (`action`), Tác nhân (`USER`, `AGENT`, `SYSTEM`, `CONNECTOR`), Kết quả (`SUCCESS`, `VERIFIED`, `DENIED_SOD`, `FLAGGED`), Mã `REQ-...`, Mã `RUN-...`.
- **Master–Detail (8 : 4):** Bảng nhật ký bất biến + Panel chi tiết bản ghi (quyết định chính sách, `correlation_id` có sao chép, `parameter_hash` SHA-256, Accordion `Dữ liệu kỹ thuật (safe_metadata)` JSON, nút `Xem bằng chứng xác minh` chuyển sang `Execution Detail`).

### 3.10. Các mô-đun hệ thống (`SystemModulesScreen.tsx`)
- **Kết nối hệ thống (`ConnectorsScreen`):** Chỉ hiển thị **GitHub Enterprise** (GitHub App RS256, Webhook HMAC-SHA256, danh sách kho lưu trữ được phép `vadiras/payment-service`, `vadiras/core-platform`, thống kê 48/50 tác vụ, quy tắc cấm wildcard `*` & bắt buộc phê duyệt 7 yếu tố cho lệnh `WRITE`, nút `Kiểm tra đồng bộ`).
- **Kho tri thức (`MemoryScreen`):** Tìm kiếm trực tiếp trên UI theo tiêu đề/nội dung dựa theo điểm nối `GET /api/v1/memory/search` (pgvector có lọc quyền), hiển thị các thẻ runbook/policy/playbook theo phạm vi phòng ban.
- **Thành viên & Phòng ban (`OrganizationScreen`):** Chế độ chỉ đọc theo Backend Core (`GAP-017`), hiển thị bảng thành viên tổ chức VDR (mã nhân sự, họ tên, phòng ban, vai trò) và danh sách 6 phòng ban kèm số lượng yêu cầu.

---

## 4. Hạ tầng Kết nối Backend Sẵn có (`src/api/client.ts`)
- Công tắc chuyển chế độ Mock/Live qua biến môi trường: `VITE_API_BASE_URL` và `VITE_USE_MOCK_DATA`.
- `apiRequest`: Tự động gắn `Authorization: Bearer <token>`, `Content-Type: application/json`, và `Idempotency-Key` (`createIdempotencyKey()`).
- `streamWorkflowRunEvents`: Đọc luồng SSE xác thực bằng `fetch` + `ReadableStream` (không dùng `EventSource` mặc định vì không truyền được Bearer header), phát sự kiện trạng thái kết nối thực tế (`connecting`, `live`, `reconnecting`, `disconnected`).
