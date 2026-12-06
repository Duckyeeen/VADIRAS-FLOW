# VADIRAS FLOW — TỔNG HỢP TÍNH NĂNG UI PHÂN HỆ CUSTOMER (CỔNG KHÁCH HÀNG)

> **Phạm vi tài liệu:** Tổng hợp trung thực toàn bộ giao diện, tính năng, phân quyền và cơ chế cô lập dữ liệu của phân hệ Customer đang có trong `FrontEnd/vadiras-flow-frontend/src/`.  
> **JWT Scope:** `user` (Ngữ cảnh mẫu hiện tại: `PRJ-ACME-01 · Acme Corp` — Vai trò `CUSTOMER_MEMBER`).

---

## 1. Tổng quan Phân hệ Customer (Customer Project Portal)

Phân hệ **Customer (`scope === 'user'`)** là không gian phối hợp dự án độc lập giữa khách hàng (ví dụ: Acme Corp) và tổ chức vận hành VADIRAS Corp.

### 1.1. Vai trò & Cơ chế Cô lập Dữ liệu
- **3 vai trò dự án khách hàng (`CustomerProjectRole`):** `CUSTOMER_ADMIN`, `CUSTOMER_MEMBER`, `CUSTOMER_VIEWER` (hiển thị rõ badge vai trò ở header dự án).
- **Nguyên tắc cô lập nghiêm ngặt (`CUSTOMER_VISIBLE` only):**
  - Toàn bộ màn hình chỉ hiển thị yêu cầu, kết quả xác minh và trao đổi được gắn nhãn `CUSTOMER_VISIBLE`.
  - **Không có tab hay dữ liệu `INTERNAL_ONLY`**, không hiển thị quy trình nội bộ (Workflow Studio / Execution Detail / Approval Center / Audit Logs / AI Center / Danh sách nhân sự nội bộ).

---

## 2. Khung Ứng dụng & Điều hướng cho Customer (`AppShell.tsx`)

### 2.1. Thanh điều hướng bên trái (Sidebar)
Khi chuyển sang `scope === 'user'`, Sidebar tự động chuyển sang cấu trúc 3 mục gọn nhẹ:
1. **`Dự án của tôi`** (Màn hình chính đang hoạt động).
2. **`Lời mời dự án`** (Có badge hiển thị số lời mời đang ở trạng thái `pending`; hiện kích hoạt Toast thông báo số lượng lời mời chờ phản hồi).
3. **`Cài đặt tài khoản`** (Hiển thị Toast thông báo cài đặt tài khoản khách hàng).

### 2.2. Thanh trên cùng (Topbar)
- **Breadcrumb:** `VADIRAS FLOW / Cổng khách hàng / PRJ-ACME-01`.
- **Chuông thông báo:** Đếm tổng số lời mời dự án đang ở trạng thái `pending` (`pendingInvites.length`).
- **Bộ chuyển ngữ cảnh (3 JWT Scopes):** Cho phép chuyển qua lại với Không gian Doanh nghiệp và Không gian Cá nhân.
- **Hồ sơ đại diện khách hàng:** Hiển thị chữ cái đại diện `AC`, tên `Đại diện Acme` và mã dự án `PRJ-ACME-01`.

---

## 3. Chi tiết Màn hình Cổng Dự án Khách hàng (`CustomerPortalScreen.tsx`)

### 3.1. Banner Lời mời Dự án (`customerInvitations`)
- Tự động xuất hiện ở đầu trang khi có lời mời ở trạng thái `pending` (tuân thủ chữ thường theo enum `ProjectInvitationStatus`: `pending`, `accepted`, `declined`, `revoked`, `expired`).
- Hiển thị thông tin: mã dự án (`project_code`), tên dự án (`project_name`), vai trò được mời (`Thành viên`) và tổ chức gửi lời mời (`organization_name`).
- **2 thao tác trực tiếp:** `Từ chối` (`declined`) và `Chấp nhận` (`accepted`) — cập nhật trạng thái ngay trên UI, giảm badge đếm thông báo và hiển thị Toast xác nhận.

### 3.2. Header Dự án & Gửi Yêu cầu Mới
- Hiển thị tiêu đề `PRJ-ACME-01 · Cổng thanh toán Acme`, badge trạng thái `Đang hoạt động` và badge vai trò `CUSTOMER_MEMBER`.
- Nút **`Gửi yêu cầu mới`**: Hiện gắn thông báo điểm nối API `POST /api/v1/customer/projects/{project_id}/requests`.

### 3.3. Danh sách Yêu cầu trong Dự án (Cột trái — Master)
- **Bộ lọc trạng thái (4 chế độ):** `Tất cả`, `Đang xử lý` (`IN_PROGRESS`), `Cần làm rõ` (`NEEDS_INFORMATION`), `Đã giải quyết` (`RESOLVED`).
- **Thẻ yêu cầu (`CustomerProjectRequest`):**
  - Mã yêu cầu (`request_number`, ví dụ `REQ-...`), mức ưu tiên (`P1`, `P2`, ...), thời gian cập nhật gần nhất.
  - Tiêu đề yêu cầu, loại yêu cầu (`Sự cố`, `Tiếp nhận mới`, `Thay đổi`).
  - Trạng thái tổng hợp (`Đã xác minh`, `Cần làm rõ`, `Đang xử lý`).

### 3.4. Chi tiết Yêu cầu An toàn cho Khách hàng (Cột phải — Detail)
1. **Phần đầu hồ sơ:** Mã yêu cầu, badge trạng thái (`Đã giải quyết`, `Cần làm rõ`, `Đang xử lý`), badge ưu tiên, thời gian cập nhật và tiêu đề đầy đủ.
2. **Khối Kết quả xác minh công khai:**
   - Chỉ hiển thị kết quả xác minh công khai với badge `Hiển thị khách hàng`.
   - Hiển thị 3 trạng thái xác minh thực tế: `Đã xác minh đầy đủ (VERIFIED)`, `Xác minh một phần (PARTIALLY_VERIFIED)`, hoặc `Chưa xác minh (UNVERIFIED)`.
   - Kèm mã tham chiếu xác minh (`verification_ref`) và thời điểm xác minh (`verification_time`).
3. **Khối Trao đổi & Bổ sung làm rõ:**
   - Hiển thị danh sách `public_messages` (tác giả, thời gian, nội dung).
   - Không tồn tại tab nội bộ.
4. **Thanh Phản hồi Công khai (Sticky Bottom Form):**
   - Ô nhập liệu `Nhập bình luận công khai hoặc bổ sung thông tin làm rõ...` + nút `Gửi phản hồi`.
   - Khi gửi sẽ nối thẳng tin nhắn mới với tác giả `Đại diện Acme` và thời gian `Vừa xong` vào luồng trao đổi, kèm Toast xác nhận.

---

## 4. Ghi chú Trạng thái Hoàn thiện UI hiện tại
- **Hoạt động đầy đủ trên state UI:** Phản hồi lời mời dự án (Chấp nhận/Từ chối), lọc yêu cầu theo trạng thái, chọn xem chi tiết từng yêu cầu, hiển thị kết quả xác minh công khai và gửi phản hồi công khai vào luồng trao đổi.
- **Điểm chờ gắn Form / Sub-route khi nối Backend:** Nút `Gửi yêu cầu mới` và 2 mục phụ trên Sidebar (`Lời mời dự án`, `Cài đặt tài khoản`) hiện đang hiển thị Toast mô tả endpoint/ngữ cảnh để sẵn sàng mở form/màn hình chi tiết khi tích hợp API thật.
