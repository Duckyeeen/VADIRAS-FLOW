# VADIRAS FLOW — ĐẶC TẢ TÁI CẤU TRÚC GUI & UX (UI/UX REDESIGN SPEC)

> **Phiên bản:** v1.0  
> **Tài liệu song hành:** [FRONTEND_ADJUSTMENT_REQUEST.md](file:///c:/GitHub/VADIRAS-FLOW/docs/UI_docs/FRONTEND_ADJUSTMENT_REQUEST.md)  
> **Mục tiêu:** Chuẩn hóa kiến trúc thông tin (IA), hệ thống bố cục phẳng hiện đại và wireframe cấu trúc cho toàn bộ 3 phân hệ (`Business`, `Customer`, `Personal`), loại bỏ tình trạng *"box lồng box"*, nhồi nhét thông tin và phân mảnh điều hướng, đồng thời tích hợp mượt mà các module Backend mới (`/business/projects`, `/customer/projects`, `/personal/*`, Auth & Context Switcher).

---

## 1. Tổng quan & Mục tiêu Redesign

### 1.1. Giữ nguyên bản sắc thương hiệu (Visual Identity)
- **Bảng màu cốt lõi:** Sidebar Dark Olive (`#1F2418` / `#242B1B`), nền canvas kem ấm (`#F7F7F3`), surface trắng tinh (`#FFFFFF`), màu nhấn Olive (`#65734B`) / Sage (`#A6AD87`), kết hợp 5 màu ngữ nghĩa (`Blue #647FCE`, `Teal #3C9A7B`, `Amber #D6A044`, `Coral #D56A62`, `Violet #8B78C5`).
- **Typography & Micro-UI:** Font sạch dễ đọc (Inter/Plus Jakarta Sans), số liệu dạng `tabular-nums`, badge trạng thái dịu mắt (soft-pill).

### 1.2. 5 Vấn đề cấu trúc phải loại bỏ triệt để
1. **Box lồng Box (Nested Card Fatigue):** Cấm đặt card bo góc có viền/shadow bên trong một card bo góc khác. Dùng đường kẻ mảnh (`1px solid #E5E7EB`) và khoảng thở (whitespace) để phân tách vùng nội dung.
2. **Container bị bóp hẹp giữa màn hình:** Mở rộng vùng làm việc trên Desktop lên `max-w-[1440px]` hoặc fluid (`w-full px-6`) cho các trang bảng, log, inbox và studio; chỉ giữ `max-w-4xl` cho trang Cài đặt / Đọc tài liệu.
3. **Lạm dụng Master–Detail cố định cho bảng dữ liệu:** Chỉ giữ bố cục 2 cột chia sẵn cho màn *Hàng đợi xử lý* (Phê duyệt, Đầu việc). Các màn danh sách (*Yêu cầu*, *Kiểm toán*, *Trợ lý AI*, *Kho tri thức*, *Lượt chạy*, *Dự án*) phải dùng bảng **100% chiều rộng** kết hợp **Slide-over Inspector Drawer** khi người dùng bấm chọn dòng.
4. **Rò rỉ thuật ngữ kỹ thuật của Developer ra UI:** Tuyệt đối xóa bỏ các chuỗi như `GET /metrics/agents`, `GET /api/v1/memory/search`, `GAP-017`, `parameter_hash` thô ở tiêu đề chính; đưa mã kỹ thuật xuống tầng phụ (tooltip/tab Kỹ thuật).
5. **Sidebar phân mảnh (13+ icon):** Gom nhóm theo miền nghiệp vụ và chuyển các màn con/chi tiết (*Workflow Builder*, *Execution Detail*, *Invitations*, *Cost Metrics*) thành **Tabs** hoặc **Sub-routes**, không treo hết lên Sidebar cấp 1.

---

## 2. Hệ thống Quy chuẩn Layout & Surface (Design System Structural Rules)

### 2.1. Quy tắc Surface & Độ sâu (Elevation)
- **Tầng 0 (Canvas):** Nền `#F7F7F3` (hoặc `#FFFFFF` với màn Split Inbox full-bleed).
- **Tầng 1 (Surface duy nhất):** Container trắng `#FFFFFF`, viền `1px` mảnh (`#E6E6DF`), bo góc thống nhất (`10px–12px`). **Tuyệt đối không tạo tầng card thứ 2 bên trong Surface.**
- **Phân tách bên trong Surface:** Dùng `border-b` / `border-r` `1px`, nền hover nhạt (`#F4F4EF`), hoặc nhóm Key–Value dạng lưới phẳng không viền.
- **Tầng 2 (Overlay):** Chỉ dùng cho **Slide-over Drawer** (`480px–560px`, nền `#FFFFFF`, shadow nhẹ cạnh trái), **Command Palette (`⌘K`)**, và **Modal xác nhận** (`ConfirmDialog`).

### 2.2. Quy tắc Viewport Width & Spacing
| Loại màn hình | Độ rộng tối đa | Padding ngang | Ghi chú |
| :--- | :--- | :--- | :--- |
| Dashboard / Data Table / Studio | `w-full max-w-[1600px]` | `24px` (`px-6`) | Tận dụng tối đa chiều ngang màn hình Desktop |
| Split Inbox (Approvals / Tasks) | `w-full` (Full-bleed) | `0px` (dính mép shell) | Tối đa chiều cao `h-[calc(100vh-56px)]`, cuộn độc lập 2 cột |
| Settings / Account / Policy Docs | `max-w-4xl` (`896px`) | `24px` (`px-6`) | Tránh dòng chữ quá dài gây mỏi mắt |

### 2.3. Chuẩn hóa 3 Mẫu Layout cho toàn hệ thống

#### Pattern A: Full-Width Data Table + Slide-over Inspector Drawer
*Áp dụng cho:* `Yêu cầu (Requests)`, `Kiểm toán (Audit)`, `Trợ lý AI (AI Center)`, `Kho tri thức (Memory)`, `Lượt thực thi (Runs List)`, `Dự án (Projects List)`.

```text
+-----------------------------------------------------------------------+
| Page Title              [1-line Summary Strip]        [+ Primary CTA] |
+-----------------------------------------------------------------------+
| [Search input...]  [Status Tabs / Chips]  [+ Filter]   [View/Export]  |
+-----------------------------------------------------------------------+
| Col 1        | Col 2        | Col 3      | Col 4     | Status   | Act |
|--------------+--------------+------------+-----------+----------+-----|
| Row 1 (click) ---------------------------------------------> [Opens Drawer]
| Row 2        |              |            |           |          |     |
+-----------------------------------------------------------------------+
                                       +--------------------------------+
                                       | Drawer Header (Code + Status)  |
                                       | [Tab 1] [Tab 2] [Tab 3]        |
                                       | Key-Value / Content / Actions  |
                                       +--------------------------------+
```

#### Pattern B: Full-Bleed Split Inbox + Sticky Bottom Action Bar
*Áp dụng cho:* `Trung tâm Phê duyệt (Approvals)`, `Hàng đợi Đầu việc (Human Tasks)`, `Xác nhận rủi ro (Personal Approvals)`.

```text
+-----------------------------------------------------------------------+
| Page Title       [Status Segmented Tabs]   [Search] [Only Mine] [Tool]|
+-----------------------+-----------------------------------------------+
| Queue List (360px)    | Detail Workspace (flex-1, scrollable)         |
| - Item 1 (Selected)   |  Header: ID + Risk/Priority + SLA Countdown   |
|   Title (2 lines)     |  Flat Key-Value Grid (4 cols, no inner boxes) |
|   Meta + SLA          |  Thin Banner (SoD check / Instructions)       |
|-----------------------|  Hairline Accordions (7-factor / JSON / Tech) |
| - Item 2              |                                               |
|   ...                 |-----------------------------------------------|
|                       | Sticky Footer: [Note Input] [Reject] [Approve]|
+-----------------------+-----------------------------------------------+
```

#### Pattern C: Sticky Header + Horizontal Sub-tabs / Full-screen Studio
*Áp dụng cho:* `Chi tiết Lượt chạy (Execution Detail)`, `Chi tiết Dự án (Project Workspace)`, `Xưởng thiết kế (Workflow Studio)`, `Cài đặt Hệ thống (Settings)`.

```text
+-----------------------------------------------------------------------+
| <- Back | Title + Status Badge + Live Pill   | [Primary] [More ...]   |
|         | Sub-tabs: [Tab A] [Tab B] [Tab C] [Tab D]                   |
+-----------------------------------------------------------------------+
| Conditional Alert Banner (e.g. Pending Approval / Verify Email)       |
+-----------------------------------------------------------------------+
| Main Workspace (Single-level clean grid or Canvas)                    |
+-----------------------------------------------------------------------+
```

### 2.4. Global Command Palette (`⌘K`) & Quy chuẩn UX Copywriting
- **Global `⌘K`:** Nâng cấp ô tìm kiếm trên Topbar thành Command Palette đa năng:
  - Tìm nhanh theo mã (`REQ-...`, `RUN-...`, `APR-...`, `TSK-...`, `PRJ-...`).
  - Tìm tri thức ngữ nghĩa (`Memory`).
  - Lệnh chuyển nhanh màn hình & chuyển ngữ cảnh (`Enterprise` / `Customer` / `Personal`).
- **UX Copywriting chuẩn SaaS:**
  - Không hiển thị tên endpoint (`GET /metrics/cost`), tên bảng DB (`safe_metadata`), hay mã ticket nội bộ (`GAP-017`) ở tiêu đề người dùng.
  - Thay bằng ngôn ngữ nghiệp vụ: *"Dữ liệu chi phí AI"*, *"Thuộc tính kỹ thuật"*, *"Chế độ chỉ đọc — Đồng bộ từ hệ thống định danh"*.

---

## 3. Tái cấu trúc Kiến trúc Thông tin (IA) & Navigation Map

### 3.1. Business (`scope === 'enterprise'`): Rút từ 13 mục xuống 7 mục + Settings Footer

| Vị trí Sidebar | Tên mục | Tuyến & Cấu trúc Tabs bên trong |
| :---: | :--- | :--- |
| 1 | **Tổng quan** | `/business/dashboard` — Dashboard 3 hàng tinh gọn (4 KPI + Phân tích vận hành + Việc cần xử lý ngay) |
| 2 | **Yêu cầu** | `/business/requests` — Pattern A: Bảng toàn chiều rộng + Drawer chi tiết (Tab: `Tổng quan`, `Trao đổi`, `Phân tích AI`, `Xác minh`) |
| 3 | **Đầu việc** | `/business/tasks` — Pattern B: Split Inbox xử lý `OPEN / CLAIMED / BLOCKED / COMPLETED` |
| 4 | **Dự án khách hàng** | `/business/projects` — Pattern A -> Click mở `/business/projects/:projectId` (Pattern C: Tabs `Tổng quan & Yêu cầu`, `Lời mời`, `Thành viên`) |
| 5 | **Tự động hóa** | `/business/automation` — 2 Tabs: `Quy trình` (nút thiết kế mở **Studio toàn màn hình** `/business/workflows/:id/studio`) \| `Lượt thực thi` (bảng run -> click mở `/business/runs/:runId`) |
| 6 | **Kiểm soát** | `/business/governance` — 2 Tabs: `Phê duyệt` (có badge đếm `PENDING`, Pattern B) \| `Kiểm toán` (Pattern A, hiện theo quyền) + nút `Giả lập chính sách` mở Drawer |
| 7 | **Trí tuệ & Tri thức** | `/business/intelligence` — 3 Tabs: `Đội ngũ Trợ lý AI` \| `Chi phí LLM` \| `Kho tri thức` |
| *Footer* | **Cài đặt hệ thống** | `/business/settings` — Sidebar con bên trái: `Thành viên & Phòng ban` \| `Kết nối GitHub` \| `Tài khoản & Bảo mật` |

### 3.2. Customer (`scope === 'user'`): Tối giản 3 mục, cô lập `CUSTOMER_VISIBLE`
1. **Dự án của tôi** (`/customer/projects`):
   - Selector chuyển giữa nhiều dự án `ACTIVE` (`GET /api/v1/customer/projects`).
   - Pattern A bên trong dự án: Bảng yêu cầu + nút `+ Gửi yêu cầu mới` + Slide-over Drawer chi tiết (`Trao đổi công khai`, khối `Bổ sung làm rõ` khi `NEEDS_INFORMATION`, tab `Kết quả xác minh`).
2. **Lời mời dự án** (`/customer/invitations`):
   - Cổng kiểm tra `verification_required`: hiển thị nút xác minh nếu chưa xác minh email; hiển thị danh sách lời mời kèm thao tác `Chấp nhận / Từ chối` và tự đánh dấu `seen`.
3. **Tài khoản** (`/customer/account`):
   - Trạng thái xác minh email, đổi email (`PATCH /auth/account/email`), đổi mật khẩu (`POST /auth/password/change`).

### 3.3. Personal (`scope === 'personal'`): Rút từ 8 mục xuống 5 mục nhẹ nhàng
1. **Tổng quan** (`/personal/overview`): Banner cổng xác minh email (ẩn nút demo khi Live) + Ô tạo nhanh yêu cầu + Thẻ `Chờ bạn xác nhận` + Hoạt động gần đây.
2. **Công việc** (`/personal/work`): 2 Tabs `Yêu cầu cá nhân` (kèm AI Analyze & Propose) \| `Tác vụ`.
3. **Tự động hóa** (`/personal/automation`): 2 Tabs `Quy trình (11 bước)` (mở Studio không có `CONNECTOR_ACTION`) \| `Lượt chạy` (SSE Live + điều khiển).
4. **Xác nhận rủi ro** (`/personal/approvals`): Pattern B (Split Inbox gọn nhẹ, hiển thị `parameter_hash`, nút `Xác nhận / Từ chối`).
5. **Bộ nhớ & Riêng tư** (`/personal/privacy`): 3 Tabs `Bộ nhớ riêng tư` (Tìm kiếm + Tạo mới) \| `Lịch sử hoạt động` \| `Cài đặt & Dữ liệu` (Đổi tên workspace, Xuất JSON, Xóa lưu trữ 30 ngày với gõ `"DELETE"`, Đăng xuất mọi thiết bị).

---

## 4. Đặc tả Redesign Chi tiết cho từng màn hình trọng tâm

### 4.1. Chi tiết Lượt thực thi (`Execution Detail`)
- **Mục tiêu sửa lỗi giao diện cũ:** Loại bỏ 6 box chồng dọc, tránh vỡ layout hàng ngang 7 bước khi workflow có 12–30 bước, và cho phép duyệt ngay tại chỗ không bị bật sang trang khác.
- **Cấu trúc mới (Pattern C):**

```text
+---------------------------------------------------------------------------+
| <- Quay lại | Yêu cầu Thay đổi Có Cổng Phê duyệt  [RUN-8419] (Chờ duyệt)  |
|             | Yêu cầu: REQ-000002 -> | Bắt đầu: 13:48 | (•) Đang cập nhật |
|             | [Tạm dừng]  [Lập phương án lại (0/2)]  [Hủy lượt chạy]      |
+---------------------------------------------------------------------------+
| [!] Đang chờ phê duyệt APR-0042 (Cập nhật Issue CI/CD · Còn 23:45:12)       |
|                                               [ Xem & Phê duyệt ngay -> ] |
+------------------------------------+--------------------------------------+
| TIẾN TRÌNH BƯỚC (4/7)              | [Dòng sự kiện (4)] [Bước đang chọn]  |
|                                    | [Bằng chứng (2)]   [Lập phương án]   |
| (✓) 01. Khởi phát            0.2s  |--------------------------------------|
| (✓) 02. Phân loại            1.1s  | 14:15:09  [•] Tạm dừng tại phê duyệt |
| (✓) 03. Phân tích AI         3.4s  |           Chờ duyệt APR-0042         |
| (●) 04. Phê duyệt        Đang chờ  |--------------------------------------|
| ( ) 05. Cập nhật GitHub            | 14:15:08  [•] Hoàn tất Phân tích AI  |
| ( ) 06. Kiểm chứng                 |           Đánh giá rủi ro mức Cao.   |
| ( ) 07. Hoàn tất                   |--------------------------------------|
|                                    | 14:15:04  [•] Hoàn tất Phân loại     |
| ---------------------------------- |--------------------------------------|
| Thông số kỹ thuật (Expandable)     | 14:15:02  [•] Đồng bộ ban đầu        |
+------------------------------------+--------------------------------------+
```
- **Điểm cải tiến UX:**
  - Stepper dọc bên trái hỗ trợ tốt từ **2 đến 30 bước** (`node_runs` động), không gãy layout.
  - Bấm `Xem & Phê duyệt ngay` mở **Slide-over Approval Drawer** ngay trên trang, xử lý xong SSE tự cập nhật sang bước 05.
  - Bằng chứng (`ExecutionEvidenceOut`) và Replan (`proposed_graph`) nằm gọn trong các Tab thay vì chiếm thêm 2 tầng box lớn ở dưới.

### 4.2. Trung tâm Phê duyệt (`Approval Center`)
- **Cấu trúc mới (Pattern B — Full-Bleed Split Inbox):**
  - **Toolbar đơn trên cùng:** Segmented filter (`Chờ duyệt (3)` \| `Đã duyệt` \| `Từ chối` \| `Hết hạn`) + Search `REQ-...` + Checkbox `Chỉ hiện mục tôi có thể duyệt` + Nút phụ `Giả lập chính sách` (mở Drawer `POST /governance/evaluate`).
  - **Cột trái (`360px`):** Danh sách phẳng phân tách bằng đường kẻ `1px`, hiển thị tối đa 3 lớp thông tin: Mã + Badge rủi ro, Tiêu đề 2 dòng, Mã `REQ-...` + SLA đếm ngược (cảnh báo `Không thể tự duyệt` bằng text coral nhỏ nếu trùng người tạo).
  - **Cột phải (không box lồng box):**
    - Header: Mã `APR-0042` + Trạng thái + SLA còn lại bên phải.
    - **Key–Value Grid phẳng (4 cột, không nền xám bọc):** `Người yêu cầu`, `Tài nguyên tác động`, `Yêu cầu gốc`, `Thẩm quyền duyệt`.
    - **Dải SoD:** 1 dòng thông báo mỏng (xanh khi hợp lệ, đỏ khi vi phạm SoD hoặc thiếu vai trò).
    - **2 Accordion hairline:** `Kiểm tra ràng buộc 7 yếu tố (7/7 đạt)` & `Tham số thực thi (JSON)` (kèm nút Sao chép).
    - **Sticky Decision Bar dính đáy:** Ô nhập `Lý do quyết định` + Nút `Từ chối` / `Phê duyệt`.

### 4.3. Trung tâm AI & Chi phí (`AI & Knowledge` -> Tab `Đội ngũ Trợ lý AI` & `Chi phí LLM`)
- **Thay đổi cấu trúc (Pattern A):**
  - Tách khối `Chi phí AI` sang tab riêng **`Chi phí LLM`** (hiển thị đầy đủ `total_llm_calls`, 3 phân khúc `ACTUAL` / `ESTIMATED` / `UNKNOWN`, token prompt/completion, bảng breakdown và hộp lưu ý `cost_disclosure`).
  - Trên tab **`Đội ngũ Trợ lý AI`**:
    - **Bỏ 4 KPI card lặp nghĩa + 4 mini-box bên phải.** Thay bằng **1 dải KPI phẳng 3 chỉ số** (`Tổng lượt chạy: 108`, `Tỷ lệ thành công: 94,4% (6 lỗi)`, `Giới hạn an toàn: Tối đa 2 vòng · Song song ≤ 4`).
    - **Bảng 9 trợ lý AI 100% chiều rộng:** Cột `Trợ lý AI (role_code)`, `Phạm vi`, `Năng lực (Capabilities)`, `Lượt chạy`, `Tác vụ`, `Tỷ lệ đạt (mini bar)`, `Độ trễ TB`.
    - Bấm vào 1 dòng mới mở **Inspector Drawer** xem mô tả chi tiết, quyền mặc định và giới hạn vòng chạy.

### 4.4. Kho tri thức (`Memory` -> Tab `Kho tri thức`)
- **Cấu trúc mới (Pattern A):**
  - Toolbar: Ô tìm kiếm ngữ nghĩa + **Tabs 5 nhóm `memory_class`** (`Tất cả`, `Yêu cầu`, `Quy trình`, `Thực thi`, `Kiến thức`, `Phản hồi`) + Dropdown `Phòng ban` + Nút **`+ Thêm tri thức`** (quyền `requests:update`).
  - Danh sách dạng **Directory Rows** (1 surface duy nhất, phân cách `1px`): Tiêu đề, trích đoạn nội dung 1 dòng, tag phòng ban, `review_status` (`PROMOTED` / `DRAFT`), `verification_status` (`VERIFIED` / `UNVERIFIED`), độ tương đồng (`score`).
  - Bấm dòng mở **Reader Drawer**: Đọc toàn văn, nguồn gốc (`provenance_source`), dải cảnh báo `advisory_notice` (chỉ mang tính tham khảo), và nút **`Thăng hạng (Promote)`** nếu đủ quyền `workflows:manage`.

### 4.5. Kết nối hệ thống (`Settings` -> `Kết nối GitHub`)
- **Cấu trúc mới (`max-w-5xl`, Header + 3 Tabs phẳng):**
  - **Header:** Logo GitHub Enterprise + Badge trạng thái (`Đã kết nối · Chế độ Mock/App`) + Nút **`Đồng bộ dự phòng (Reconcile)`** + Nút **`+ Cấu hình Installation`**.
  - **Tab 1 — Phạm vi & Kho lưu trữ:** Bảng `allowed_repos` (không có `*`), trạng thái active, quy tắc bảo mật (cấm wildcard `*`, bắt buộc phê duyệt 7 yếu tố cho lệnh `WRITE`).
  - **Tab 2 — Năng lực hỗ trợ (`Capabilities`):** Bảng liệt kê từng action (`READ`/`WRITE`), quyền tối thiểu, phương thức xác minh, hỗ trợ idempotency.
  - **Tab 3 — Lịch sử Webhook:** Bảng `recent_webhooks` (`delivery_id`, `event_type`, `repository`, trạng thái chữ ký `HMAC-SHA256`, liên kết `RUN-...`, thời gian xử lý).

### 4.6. Trung tâm kiểm toán (`Kiểm soát` -> Tab `Kiểm toán`)
- **Cấu trúc mới (Pattern A):**
  - **Loại bỏ 3 KPI card to** (thay bằng dải `1-line Compliance Summary` trên đầu bảng: `2 chờ duyệt bảo mật · 5,9% lỗi xác minh · 3 SLA quá hạn` kèm link sang tab Phê duyệt).
  - **Filter Bar 1 hàng gọn:** Ô tìm kiếm + 4 dropdown/chip lọc (`Hành động`, `Tác nhân`, `Kết quả`, `Yêu cầu / Lượt chạy` map về UUID thật).
  - **Bảng Nhật ký bất biến 100% chiều rộng:** Hiển thị đầy đủ `Thời gian`, `Tác nhân`, `Hành động`, `Tài nguyên`, `Quyết định chính sách`, `Kết quả`, `Mã tương quan`.
  - Bấm dòng mở **Audit Inspector Drawer**: Xem `parameter_hash` (sao chép 1 click), JSON `safe_metadata` có syntax highlight và nút `Mở bằng chứng xác minh`.

### 4.7. Thành viên & Phòng ban (`Settings` -> `Thành viên & Phòng ban`)
- **Cấu trúc mới (Tabs toàn chiều rộng trong Settings, xóa nhãn `GAP-017`):**
  - **Header:** `Thành viên & Phòng ban` + Badge nhẹ `Chỉ đọc` (tooltip: *"Dữ liệu thành viên và phòng ban được đồng bộ chỉ đọc từ hệ thống định danh tổ chức"*).
  - **Tab 1 — Thành viên:** Bảng full-width (`Mã nhân sự`, `Họ và tên`, `Email`, `Phòng ban`, `Vai trò`, `Trạng thái`) kèm ô lọc theo phòng ban và `user_kind`.
  - **Tab 2 — Phòng ban (6 đơn vị):** Bảng hoặc lưới 3 cột phẳng hiển thị `Mã phòng`, `Tên phòng ban`, `Mô tả`, `Số yêu cầu đang mở`, `Số đầu việc`.

### 4.8. Các màn hình bổ sung / nâng cấp khác
- **Dashboard (`Tổng quan`):** Giữ Bento 3 hàng trên `max-w-[1600px]`: Hàng 1 (4 KPI thực có phân số) -> Hàng 2 (Khối lượng phòng ban 7 cột + Tình trạng SLA 5 cột) -> Hàng 3 (Lượt chạy gần đây 6 cột + Chờ phê duyệt & Đầu việc cần xử lý 6 cột). Gỡ bỏ khối *Chi phí AI* và *Kết nối* khỏi Dashboard vì đã có nhà riêng.
- **Quản lý Yêu cầu (`Requests`):** Chuyển từ Master–Detail cố định sang **Pattern A** (Bảng toàn chiều rộng đủ 8 trạng thái `RequestStatus` + Drawer chi tiết có 4 tab `Tổng quan & Điều phối`, `Trao đổi`, `Phân tích AI & Đề xuất`, `Xác minh`).
- **Quản lý Dự án Business (`/business/projects`):** Bảng danh sách dự án (gắn badge `Cách ly nội bộ` cho `INTERNAL_QUARANTINE`) -> Click mở `/business/projects/:projectId` dùng **Pattern C** với 3 tab (`Yêu cầu dự án`, `Lời mời`, `Thành viên`).
- **Auth & Context Switcher:** Màn hình Auth Split-screen (Trái: minh họa/giới thiệu nền tảng Olive nhẹ; Phải: Card đăng nhập 3 tab `Cá nhân` / `Khách hàng` / `Doanh nghiệp` + luồng Register / Verify Email / Reset Password). Topbar Context Switcher dạng Popover chia 3 nhóm rõ ràng: `Không gian cá nhân`, `Tổ chức doanh nghiệp`, `Dự án khách hàng`.

---

## 5. Checklist Kiểm tra Thiết kế (UI/UX QA Gate)

Trước khi nghiệm thu mỗi màn hình redesign, đội Frontend/Design phải kiểm tra đủ 7 tiêu chí:

- [ ] **Không lồng card:** Không có thành phần nào có viền/bo góc lồng bên trong một card bo góc khác (tối đa 1 tầng surface trắng).
- [ ] **Không lãng phí chiều ngang:** Các trang bảng/inbox tận dụng `max-w-[1600px]` hoặc full-bleed, không nén bảng vào 50–60% màn hình.
- [ ] **Không rò rỉ chuỗi dev:** Đã xóa toàn bộ `GET /api/...`, `GAP-017` khỏi tiêu đề/nhãn hiển thị cho người dùng cuối.
- [ ] **Drawer thay cho Split cố định ở trang bảng:** Các trang *Yêu cầu*, *Kiểm toán*, *Trợ lý AI*, *Kho tri thức*, *Dự án* chỉ mở Inspector Drawer khi người dùng click chọn dòng.
- [ ] **Hiển thị theo tầng (Progressive Disclosure):** JSON payload, `SHA-256`, `Temporal Run ID` nằm trong Tab Kỹ thuật hoặc Accordion đóng mặc định.
- [ ] **Điều hướng tinh gọn:** Sidebar Business ≤ 7 mục (+ Settings), Personal ≤ 5 mục, Customer ≤ 3 mục; Studio & Run Detail là sub-route chứ không nằm trên Sidebar cấp 1.
- [ ] **Đồng bộ dữ liệu & hợp đồng API:** Mọi thay đổi layout vẫn tuân thủ 100% schema, enum, RBAC và error handling quy định tại [FRONTEND_ADJUSTMENT_REQUEST.md](file:///c:/GitHub/VADIRAS-FLOW/docs/UI_docs/FRONTEND_ADJUSTMENT_REQUEST.md).
