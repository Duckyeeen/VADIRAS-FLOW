# VADIRAS FLOW — TỔNG HỢP TÍNH NĂNG UI PHÂN HỆ PERSONAL (KHÔNG GIAN CÁ NHÂN)

> **Phạm vi tài liệu:** Tổng hợp trung thực toàn bộ giao diện, tính năng, cổng bảo mật và quyền riêng tư của phân hệ Personal đang có trong `FrontEnd/vadiras-flow-frontend/src/`.  
> **JWT Scope:** `personal` (Ngữ cảnh mẫu hiện tại: `Cá nhân · Minh Anh` — `PersonalWorkspace` cô lập hoàn toàn với tổ chức và khách hàng).

---

## 1. Tổng quan Phân hệ Personal (`PersonalWorkspace`)

Phân hệ **Personal (`scope === 'personal'`)** cung cấp không gian làm việc AI riêng tư cho người dùng cá nhân, tách biệt dữ liệu 100% khỏi Business (Enterprise) và Customer Project Portal.

### 1.1. Các Quy tắc An toàn & Cô lập trên UI
- **Cổng kiểm soát Xác minh Email (`EMAIL_VERIFICATION_REQUIRED`):**
  - Khi `personalEmailVerified === false`, UI hiển thị banner cảnh báo và tự động **vô hiệu hóa (`disabled`)** các hành động tạo yêu cầu mới, mở xưởng quy trình cá nhân và nút thao tác trên danh sách yêu cầu cho tới khi người dùng xác minh email.
- **Quy trình cá nhân giới hạn 11 bước an toàn:**
  - Chỉ hỗ trợ tối đa 11 loại bước an toàn cá nhân, **loại bỏ hoàn toàn `CONNECTOR_ACTION` doanh nghiệp** (không kết nối vào hệ thống tổ chức hay GitHub doanh nghiệp).
- **Cô lập quyền riêng tư:** Mọi thao tác xóa không gian cá nhân đều cam kết **không ảnh hưởng** tới tài khoản Enterprise hoặc Customer (nếu có).

---

## 2. Khung Ứng dụng & Điều hướng cho Personal (`AppShell.tsx`)

### 2.1. Thanh điều hướng bên trái (Sidebar)
Khi chuyển sang `scope === 'personal'`, Sidebar hiển thị **8 mục chuyên biệt** cho cá nhân:
1. **`Tổng quan`** (Màn hình chính đang hoạt động).
2. **`Yêu cầu cá nhân`**
3. **`Tác vụ`**
4. **`Quy trình (11 bước)`**
5. **`Lượt chạy`**
6. **`Xác nhận rủi ro`** (Có badge hiển thị số lượng `pendingPersonalApprovals.length`).
7. **`Bộ nhớ riêng tư`**
8. **`Lịch sử`**

### 2.2. Thanh trên cùng (Topbar)
- **Breadcrumb:** `VADIRAS FLOW / Không gian cá nhân / Tổng quan`.
- **Thanh tìm kiếm nhanh:** Placeholder đổi thành `Tìm bộ nhớ riêng tư...`.
- **Chuông thông báo:** Đếm số lượng mục chờ xác nhận rủi ro cá nhân (`pendingPersonalApprovals.length`).
- **Bộ chuyển ngữ cảnh (3 JWT Scopes):** Cho phép chuyển qua lại với Không gian Doanh nghiệp và Cổng Khách hàng.
- **Hồ sơ cá nhân:** Hiển thị chữ cái đại diện `MA`, tên `Minh Anh` và nhãn kỹ thuật `scope: personal`.

---

## 3. Chi tiết Màn hình Tổng quan Không gian Cá nhân (`PersonalWorkspaceScreen.tsx`)

### 3.1. Banner Cổng Xác minh Email
- Hiện khi `!personalEmailVerified` với thông báo: *"Email chưa được xác minh — xác minh để mở khóa tạo yêu cầu, quy trình và AI cá nhân."*
- Có nút **`Xác minh ngay (Demo)`**: Khi bấm sẽ cập nhật `personalEmailVerified = true`, ẩn banner, mở khóa toàn bộ nút bị khóa và hiển thị Toast thông báo đã mở khóa 9 nhóm tính năng cá nhân.

### 3.2. Header Chào mừng & Hành động nhanh
- Biểu tượng `LuminousAiOrb` (phiên bản tĩnh/nhẹ) + lời chào `Xin chào, Minh Anh` và mô tả cô lập dữ liệu.
- 2 nút hành động chính (cả hai đều bị khóa nếu chưa xác minh email):
  - **`Xưởng quy trình (11 bước)`**: Mở xưởng quy trình cá nhân không có `CONNECTOR_ACTION` doanh nghiệp.
  - **`Tạo yêu cầu mới`**: Gắn điểm nối `POST /api/v1/personal/requests`.

### 3.3. 4 KPI Tóm tắt (`pagination.total` — không dùng % tăng trưởng giả)
1. **`Yêu cầu cá nhân`:** `12` (`3 đang xử lý`).
2. **`Tác vụ đang mở`:** `4` (`1 đến hạn hôm nay`).
3. **`Lượt chạy gần đây`:** `9` (`8 hoàn thành`).
4. **`Chờ bạn xác nhận`:** Giá trị động (`1` hoặc `0`), tự động giảm về `0` khi người dùng xác nhận/từ chối hành động rủi ro.

### 3.4. Khối Yêu cầu & Lượt chạy gần đây (Cột trái — 7 cột)
- Liệt kê danh sách `personalRequests` với tiêu đề, mã yêu cầu/lượt chạy, badge trạng thái (`status_label`) và nút hành động ngữ cảnh (tuân thủ điều kiện `personalEmailVerified`).
- Cuối khối có dải nhắc nhở an toàn: *"Quy trình cá nhân hỗ trợ 11 bước an toàn (không dùng Bộ kết nối doanh nghiệp)."*

### 3.5. Khối Chờ bạn xác nhận rủi ro & Bộ nhớ riêng tư (Cột phải — 5 cột)
- **Card Chờ bạn xác nhận (`personalApprovals`):**
  - Hiển thị mã phê duyệt cá nhân, mức rủi ro (`risk_label`), tiêu đề hành động rủi ro và mã băm **`parameter_hash`** kèm icon khóa.
  - 2 nút quyết định trực tiếp: **`Từ chối`** (`REJECTED`) và **`Xác nhận`** (`APPROVED`) — cập nhật trạng thái ngay trên UI, xóa khỏi hàng đợi chờ và cập nhật lại KPI + badge chuông/Sidebar.
- **Card Bộ nhớ riêng tư:**
  - Hiển thị thống kê số lượng (`18 mục đã lưu`).
  - Form tìm kiếm nhanh (`Tra cứu nhanh bộ nhớ riêng tư...`) gắn điểm nối `GET /api/v1/personal/memory/search`.

### 3.6. Thanh Quyền riêng tư & Dữ liệu cá nhân (Privacy & Data Control)
- **`Xuất dữ liệu (JSON)`:** Gửi yêu cầu xuất toàn bộ dữ liệu cá nhân (`POST /api/v1/personal/privacy/export`).
- **`Yêu cầu xóa không gian (Lưu trữ 30 ngày)`:**
  - Mở `ConfirmDialog` cảnh báo rõ không gian sẽ chuyển sang lưu trữ 30 ngày trước khi xóa vĩnh viễn và không ảnh hưởng tới tài khoản Enterprise/Customer.
  - **Cơ chế xác nhận an toàn bắt buộc:** Yêu cầu người dùng gõ chính xác chuỗi **`DELETE`** vào ô nhập mới cho phép xác nhận gửi `POST /api/v1/personal/privacy/delete-request`.

---

## 4. Ghi chú Trạng thái Hoàn thiện UI hiện tại
- **Hoạt động đầy đủ trên state & modal UI:** Cổng xác minh email (`EMAIL_VERIFICATION_REQUIRED`), khóa/mở khóa nút theo trạng thái xác minh, xử lý phê duyệt rủi ro cá nhân (đồng bộ KPI + Sidebar badge), tìm kiếm bộ nhớ riêng tư (submit toast) và luồng xác nhận xóa không gian bằng chuỗi `"DELETE"`.
- **Điểm chờ gắn Sub-route / Modal khi nối Backend:** Các mục 2–8 trên Sidebar (`Yêu cầu cá nhân`, `Tác vụ`, `Quy trình (11 bước)`, `Lượt chạy`, `Xác nhận rủi ro`, `Bộ nhớ riêng tư`, `Lịch sử`) cũng như nút `Tạo yêu cầu mới`, `Xưởng quy trình (11 bước)` và `Xuất dữ liệu (JSON)` hiện kích hoạt Toast mô tả chức năng/endpoint để sẵn sàng gắn trang con hoặc form khi kết nối Backend thật.
