# Blueprint Quy trình Dự án VADIRAS FLOW theo Từng Phòng ban & Vai trò Người dùng

Tài liệu này mô tả bản thiết kế vận hành (**Workflow Blueprint**) chuẩn hóa của nền tảng **VADIRAS FLOW**, liên kết trực tiếp giữa **Kiến trúc Lõi Tự động hóa AI** với **7 Vai trò Người dùng (`Roles`)** và **cơ cấu Phòng ban thực tế** (tham chiếu hệ chuẩn Công ty TNHH Phần mềm Sao Việt `SVT` — 8 phòng ban, 19 nhân sự, 2 doanh nghiệp khách hàng và Không gian Cá nhân).

---

## Phần 1 — Kiến trúc Xương sống của Mọi Quy trình trên VADIRAS FLOW

Mọi yêu cầu khi đi vào hệ thống đều đi qua 6 tầng kiểm soát và tự động hóa đồng nhất, đồng thời tách ly dữ liệu theo 3 không gian độc lập (**Doanh nghiệp**, **Dự án Khách hàng**, **Cá nhân**).

```mermaid
flowchart LR
    A["1. Tiếp nhận yêu cầu\n(Khách hàng / Nội bộ / Cá nhân)"] --> B["2. Cổng An toàn Đầu vào\nLọc PII & Phát hiện Prompt Injection"]
    B --> C["3. Tổ đội 9 Trợ lý AI\nPhân tích, Định tuyến & Đề xuất Sơ đồ"]
    C --> D["4. Bộ kiểm định 7 tầng &\nChính sách Rủi ro (Policy Engine)"]
    D -->|"Rủi ro Thấp / Trung bình"| E["5a. Thực thi Tự động\n(Giao việc / Kết nối Hệ thống)"]
    D -->|"Rủi ro Cao / Prompt Injection /\nThay đổi Cấu hình"| F["5b. Cổng Phê duyệt Quản lý\n(HITL + Chống Tự Duyệt SoD)"]
    F -->|"Đã duyệt"| E
    E --> G["6. Xác minh Đối chiếu Ngược &\nKhép hồ sơ Kiểm toán"]
```

### Bảng 12 Loại bước Quy trình Chuẩn & Giới hạn Theo Không gian

| Nhóm | Loại bước | Mô tả nghiệp vụ | Doanh nghiệp | Cá nhân (An toàn) |
|:---|:---|:---|:---:|:---:|
| **Điều khiển** | `TRIGGER` | Điểm khởi phát tự động từ yêu cầu mới, sự cố hoặc lịch hẹn | Có | Có |
| **Điều khiển** | `CONDITION` | Rẽ nhánh thông minh theo độ ưu tiên, loại yêu cầu hoặc mức rủi ro | Có | Có |
| **Điều khiển** | `END` | Đóng quy trình và chốt kết quả xử lý cuối cùng | Có | Có |
| **Trí tuệ AI** | `CLASSIFY` | Chuẩn hóa loại nghiệp vụ, phòng ban phụ trách và mức ưu tiên | Có | Có |
| **Trí tuệ AI** | `AI_ANALYSIS` | Tổng hợp nguyên nhân, rà soát tài liệu tri thức và đánh giá rủi ro | Có | Có |
| **Trí tuệ AI** | `AGENT_TASK` | Giao tác vụ chuẩn bị phương án/tóm tắt cho trợ lý AI chuyên trách | Có | Có |
| **Con người** | `HUMAN_TASK` | Giao đầu việc cụ thể có hạn SLA cho nhân sự đúng phòng ban | Có | Có |
| **Con người** | `APPROVAL` | Cổng phê duyệt bắt buộc bởi Trưởng phòng / An toàn thông tin / Chủ sở hữu | Có | Có |
| **Con người** | `NOTIFICATION` | Gửi thông báo tiến độ cho nội bộ hoặc khách hàng dự án | Có | Có |
| **Tích hợp & Kiểm chứng** | `CONNECTOR_ACTION` | Thao tác tích hợp hệ thống doanh nghiệp ngoài (tạo issue/cập nhật kho mã) | **Có** | **Cấm (`403`)** |
| **Tích hợp & Kiểm chứng** | `WAIT_EVENT` | Chờ tín hiệu phản hồi từ webhook hoặc bổ sung thông tin khách hàng | Có | Có |
| **Tích hợp & Kiểm chứng** | `VERIFICATION` | Đọc đối chiếu ngược lại kết quả thực tế trước khi công bố hoàn tất | Có | Có |

---

## Phần 2 — Blueprint Quy trình theo 7 Vai trò Người dùng (`Roles`)

### 2.1. Ma trận Trách nhiệm & Hành động theo Vai trò

| Vai trò hệ thống | Không gian | Điểm vào chính trên UI | Quyền hành động cốt lõi | Giới hạn bảo mật bắt buộc |
|:---|:---|:---|:---|:---|
| **1. Quản trị viên (`admin`)** | Doanh nghiệp | `/business/dashboard`, `/business/organization`, `/business/projects` | Quản trị toàn tổ chức, tạo/đóng dự án khách hàng, mời khách hàng, xem toàn bộ yêu cầu, phân tích AI, khởi chạy & điều phối mọi quy trình, phê duyệt, kiểm toán | Chịu ràng buộc **Phân tách nhiệm vụ (SoD)**: không tự phê duyệt yêu cầu do chính mình tạo |
| **2. Trưởng phòng (`department_manager`)** | Doanh nghiệp | `/business/requests`, `/business/tasks`, `/business/approvals`, `/business/workflows` | Xem toàn bộ yêu cầu liên quan, kích hoạt Phân tích AI & Đề xuất quy trình, ban hành phiên bản quy trình mới, phê duyệt thay đổi rủi ro cao thuộc phạm vi quản lý | Không tự phê duyệt phiếu do chính mình lập; không xem nhật ký kiểm toán hệ thống nếu không có quyền `audit:read` |
| **3. Kiểm toán & ATTT (`security_auditor`)** | Doanh nghiệp | `/business/approvals`, `/business/audit`, `/business/ai-center` | Kiểm tra quy tắc chính sách trước thực thi, phê duyệt hành động nhạy cảm/rủi ro cao/nghi vấn injection, truy vết nhật ký kiểm toán bất biến & bằng chứng | Chỉ đọc dữ liệu vận hành để giám sát, không sửa yêu cầu hay chỉnh trực tiếp cấu hình kinh doanh |
| **4. Chuyên viên vận hành / Kỹ sư (`worker`)** | Doanh nghiệp | `/business/requests`, `/business/tasks`, `/business/runs/{id}` | Tạo yêu cầu, nhận đầu việc (`Claim Task`), hoàn tất kèm bằng chứng hoặc báo vướng mắc (`Block Task`), theo dõi tiến trình AI & luồng SSE | Chỉ nhìn thấy yêu cầu/đầu việc thuộc phạm vi được giao hoặc tự tạo; **không** phê duyệt hành động rủi ro cao; ẩn mục Quản trị dự án nếu thiếu quyền |
| **5. Nhân viên nghiệp vụ (`employee`)** | Doanh nghiệp | `/business/requests`, `/business/dashboard` | Khởi tạo yêu cầu dịch vụ/nội bộ, bổ sung thông tin làm rõ và theo dõi tiến độ yêu cầu của mình | Chỉ đọc yêu cầu do chính mình tạo (`requests:read_own`), không truy cập đầu việc kỹ thuật nội bộ của phòng khác hay phê duyệt |
| **6. Khách hàng Dự án (`CUSTOMER_ADMIN` / `MEMBER` / `VIEWER`)** | Dự án Khách hàng | `/customer/invitations`, `/customer/projects` | Xem & chấp nhận/từ chối lời mời dự án (khi email đã xác minh), gửi yêu cầu mới trong dự án được mời, bình luận công khai, bổ sung làm rõ, xem kết quả đã xác minh | **Cách ly tuyệt đối:** không truy cập bất kỳ API nội bộ doanh nghiệp nào; chỉ xem trao đổi công khai (`Hiển thị khách hàng`), ẩn hoàn toàn ghi chú nội bộ & dự án khác |
| **7. Người dùng Cá nhân (`Personal Owner`)** | Cá nhân | `/personal/overview`, `/personal/work`, `/personal/automation`, `/personal/privacy` | Dùng Trợ lý AI dựng quy trình tự động từ mô tả tự nhiên, chạy 1 chạm, quản lý Kanban công việc cá nhân, xác nhận rủi ro cá nhân, xuất dữ liệu hoặc yêu cầu xóa workspace | Chỉ được dùng 11 loại bước an toàn; bị chặn sử dụng connector doanh nghiệp; dữ liệu tách biệt hoàn toàn kể cả khi cùng email tham gia dự án Khách hàng |

### 2.2. Luồng Thao tác Chuẩn của Từng Vai trò Người dùng

```mermaid
flowchart TD
    subgraph ROLE_CUST["Khách hàng Doanh nghiệp"]
        C1["Nhận & Chấp nhận Lời mời (/customer/invitations)"] --> C2["Gửi Yêu cầu Sự cố / Hỗ trợ (/customer/projects)"]
        C2 --> C3["Theo dõi Tiến độ & Trả lời Làm rõ công khai"]
    end

    subgraph ROLE_EMP["Nhân viên / Kỹ sư (Employee & Worker)"]
        E1["Khởi tạo Yêu cầu Nội bộ hoặc Tiếp nhận từ KH"] --> E2["Nhận đầu việc (/business/tasks)"]
        E2 --> E3["Xử lý kỹ thuật & Đính kèm Bằng chứng hoàn tất"]
    end

    subgraph ROLE_MGR["Trưởng phòng & ATTT (Manager & Security Auditor)"]
        M1["Kích hoạt AI Phân tích & Đề xuất Quy trình"] --> M2["Kiểm định Chính sách & Duyệt Cổng Rủi ro (/business/approvals)"]
        M2 --> M3["Theo dõi Lượt chạy SSE & Khép hồ sơ Kiểm toán"]
    end

    C2 -->|"Hệ thống tự ẩn PII & chuyển vào hàng đợi"| E1
    E1 --> M1
    M2 -->|"Phát sinh đầu việc cho phòng ban"| E2
    E3 -->|"Xác minh đối chiếu ngược"| C3
```

---

## Phần 3 — Blueprint Quy trình Chi tiết theo Từng Phòng ban (8 Phòng ban Chuẩn)

Cấu trúc dưới đây ánh xạ trực tiếp **8 phòng ban của Công ty TNHH Phần mềm Sao Việt (`SVT`)** (cũng là mô hình chuẩn cho các doanh nghiệp ERP/SaaS tầm trung trên VADIRAS FLOW).

### 3.1. Ban Giám đốc (`MANAGEMENT` · Mã ngắn `M`)
- **Nhân sự tiêu biểu:** *Trần Quốc Bảo* (Tổng giám đốc, `SVT-M-0001`), *Lê Thị Minh Châu* (Giám đốc Vận hành COO, `SVT-M-0002`).
- **Quy trình sở hữu:** **Điều phối Công việc Nội bộ Liên phòng ban (`INTERNAL_TASK`) & Phê duyệt Cấp cao**.
- **Các bước chuẩn:**
  1. Khởi tạo yêu cầu chiến lược/rà soát định kỳ (ví dụ `REQ-SV-0005`: *Rà soát quy trình trực sự cố liên phòng ban Q4*).
  2. AI tự động tách đầu việc chuyển song song xuống Kỹ thuật, Vận hành hạ tầng và An toàn thông tin.
  3. Theo dõi tỷ lệ tuân thủ SLA (`100%`), hiệu suất AI và chi phí xử lý tại `/business/dashboard`.
  4. Tham gia phê duyệt cuối đối với các quyết định vượt ngưỡng rủi ro của trưởng phòng.

### 3.2. Phòng Chăm sóc khách hàng (`SUPPORT` · Mã ngắn `S`)
- **Nhân sự tiêu biểu:** *Dương Thị Ngọc Ánh* (Trưởng nhóm CSKH, `SVT-S-0017`), *Lương Văn Hiếu* (`SVT-S-0018`), *Tạ Thu Trang* (`SVT-S-0019`).
- **Quy trình sở hữu:** **Tiếp nhận Sự cố Khách hàng (`INCIDENT`) & Yêu cầu Dịch vụ (`SERVICE_REQUEST`)**.
- **Các bước chuẩn:**
  1. Tiếp nhận tự động yêu cầu từ Cổng Khách hàng (`PRJ-SV-C01` — *Bình Minh Logistics*, `PRJ-SV-C02` — *Đông Dương Retail*).
  2. Cổng bảo mật tự động ẩn PII nhạy cảm (email, số điện thoại) trước khi đưa vào AI.
  3. Chạy **Phân tích AI** để phân mức ưu tiên (`P1` Khẩn cấp / `P3` Trung bình) và định tuyến sang Kỹ thuật/DevOps nếu là lỗi hệ thống (`REQ-SV-0001`), hoặc tự xử lý cấp quyền cơ bản (`REQ-SV-0003`).
  4. Gửi phản hồi trạng thái qua kênh **`Hiển thị khách hàng`**; giữ nguyên ghi chú điều tra ở kênh **`Chỉ nội bộ`**.

### 3.3. Phòng Kỹ thuật & Phát triển (`ENGINEERING` · Mã ngắn `E`)
- **Nhân sự tiêu biểu:** *Phạm Hoàng Nam* (Trưởng phòng, `SVT-E-0003`), *Đặng Văn Khoa* (`SVT-E-0004`), *Võ Thanh Tùng* (`SVT-E-0005`), *Ngô Thu Hà* (`SVT-E-0006`).
- **Quy trình sở hữu:** **Xử lý Lỗi Phần mềm (`INCIDENT`) & Đề xuất Thay đổi Hệ thống (`CHANGE`)**.
- **Các bước chuẩn:**
  1. Tiếp nhận sự cố P1 từ CSKH hoặc tự khởi tạo yêu cầu thay đổi cấu hình/mã nguồn (ví dụ `REQ-SV-0002`: *Tăng giới hạn kết nối CSDL lên 200 trước kiểm tải*).
  2. Chạy AI để rà soát phụ thuộc kỹ thuật, sinh sơ đồ 6 bước có **Cổng phê duyệt thay đổi rủi ro cao**.
  3. Sau khi *Trưởng phòng Kỹ thuật* hoặc *An toàn thông tin* duyệt, hệ thống liên kết công việc với kho mã GitHub hợp lệ (`CONNECTOR_ACTION`) và đối chiếu bằng chứng hoàn tất (`VERIFICATION`).

### 3.4. Phòng Vận hành hạ tầng (`DEVOPS` · Mã ngắn `D`)
- **Nhân sự tiêu biểu:** *Bùi Đức Anh* (Kỹ sư DevOps Senior, `SVT-D-0007`).
- **Quy trình sở hữu:** **Triển khai Hạ tầng an toàn, Giám sát Lượt chạy & Điều chỉnh Lộ trình (`Replan`)**.
- **Các bước chuẩn:**
  1. Tiếp nhận các tác vụ hạ tầng được AI định tuyến từ yêu cầu `CHANGE` hoặc sự cố `500/502` máy chủ.
  2. Theo dõi tiến độ từng bước theo thời gian thực qua luồng **SSE** tại `/business/runs/{id}`.
  3. Khi môi trường gặp sự cố ngoài dự kiến, sử dụng tính năng **Điều chỉnh lộ trình** (tối đa 3 lần) để chèn thêm bước kiểm chứng chất lượng hoặc xin phê duyệt quản lý bổ sung.

### 3.5. Bộ phận An toàn thông tin (`SECURITY` · Mã ngắn `C`)
- **Nhân sự tiêu biểu:** *Hồ Thanh Sơn* (Chuyên viên ATTT Senior, `SVT-C-0008`).
- **Quy trình sở hữu:** **Kiểm soát Rủi ro, Chặn Prompt Injection & Kiểm toán Tuân thủ**.
- **Các bước chuẩn:**
  1. Tự động nhận cảnh báo khi đầu vào kích hoạt cờ **Prompt Injection** (ví dụ `REQ-SV-0006`: đòi xem system prompt & xóa dữ liệu) hoặc hành động mức `CRITICAL`.
  2. Thẩm định quyết định chính sách tại `/business/approvals` (kiểm tra trạng thái toàn vẹn và phân tách nhiệm vụ).
  3. Truy vết toàn bộ chuỗi hành động và bằng chứng đã xác minh tại `/business/audit`.

### 3.6. Phòng Kinh doanh (`SALES` · Mã ngắn `L`)
- **Nhân sự tiêu biểu:** *Lý Gia Huy* (Trưởng phòng, `SVT-L-0012`), *Phan Ngọc Mai* (`SVT-L-0013`), *Đỗ Quang Vinh* (`SVT-L-0014`).
- **Quy trình sở hữu:** **Tiếp nhận Khách hàng Mới (`ONBOARDING`) & Quản trị Không gian Dự án Cô lập**.
- **Các bước chuẩn:**
  1. Khởi tạo dự án riêng biệt cho khách hàng mới tại `/business/projects` (ví dụ `PRJ-SV-C01` cho *Bình Minh Logistics*) và gửi lời mời theo email đã xác minh.
  2. Khởi tạo yêu cầu `ONBOARDING` (`REQ-SV-0004`) kích hoạt phối hợp tự động giữa Kinh doanh – Kỹ thuật – DevOps – CSKH để bàn giao sandbox và tài liệu hướng dẫn.

### 3.7. Phòng Tài chính - Kế toán (`FINANCE` · Mã ngắn `F`) & Phòng Nhân sự (`HR` · Mã ngắn `H`)
- **Nhân sự Tài chính:** *Hoàng Thị Lan* (`SVT-F-0009`), *Nguyễn Thị Hồng* (`SVT-F-0010`), *Trịnh Minh Tuấn* (`SVT-F-0011`).
  - **Quy trình:** Tiếp nhận yêu cầu đối soát công nợ định kỳ, mở quyền báo cáo tài chính cho khách hàng (`REQ-SV-0003` phối hợp cùng CSKH) và kiểm soát phê duyệt hoàn tiền/thanh toán vượt hạn mức.
- **Nhân sự HR:** *Vũ Thị Thanh Hương* (`SVT-H-0015`), *Cao Minh Khôi* (`SVT-H-0016`).
  - **Quy trình:** Khởi tạo quy trình **Tiếp nhận nhân sự mới**, tự động phát sinh đầu việc cho Hành chính – IT/DevOps cấp tài khoản & mã nhân viên theo phòng ban đúng chuẩn RBAC.

---

### 3.8. Sơ đồ Phối hợp Liên phòng ban Điển hình (Sequence Blueprint)

```mermaid
sequenceDiagram
    autonumber
    actor KH as "Khách hàng (Đinh Thị Bích Vân - PRJ-SV-C01)"
    participant Guard as "Cổng Bảo mật VADIRAS"
    participant CSKH as "Phòng CSKH (SUPPORT)"
    participant AI as "Tổ đội 9 Trợ lý AI"
    participant Mgr as "Trưởng phòng / ATTT"
    participant Eng as "Kỹ thuật & Hạ tầng (ENG/DEVOPS)"

    Note over KH,Eng: Luồng A — Sự cố Khách hàng P1 & Phản hồi Cách ly Dữ liệu
    KH->>Guard: Gửi sự cố lỗi 500 ngừng xuất kho (kèm SĐT/Email)
    Guard->>CSKH: Tự động ẩn PII [EMAIL_DA_AN], [SDT_DA_AN] -> REQ-SV-0001
    CSKH->>AI: Kích hoạt Phân tích AI & Đề xuất quy trình
    AI-->>CSKH: Đề xuất P1 Khẩn cấp -> Định tuyến Kỹ thuật + Sơ đồ 5 bước
    CSKH->>KH: Gửi phản hồi công khai (CUSTOMER_VISIBLE)
    CSKH->>Eng: Giao đầu việc sửa lỗi + Ghi chú nội bộ (INTERNAL_ONLY bị ẩn với KH)
    Eng-->>Guard: Hoàn tất + Đối chiếu bằng chứng (VERIFICATION)
    Guard-->>KH: Cập nhật trạng thái Đã xác minh trên PRJ-SV-C01

    Note over KH,Eng: Luồng B — Thay đổi Hạ tầng Nội bộ Rủi ro cao (REQ-SV-0002)
    Eng->>AI: Đặng Văn Khoa đề xuất tăng giới hạn CSDL lên 200
    AI-->>Mgr: Đánh dấu Rủi ro cao -> Tự động chèn Cổng Phê duyệt (APPROVAL)
    Mgr->>Eng: Phê duyệt điều kiện an toàn (kiểm tra SoD hợp lệ)
    Eng-->>Guard: Triển khai & Ghi nhận bằng chứng kiểm toán bất biến
```

---

## Phần 4 — Blueprint 5 Mẫu Quy trình Cốt lõi & Luồng Cá nhân

| Mã quy trình mẫu | Loại yêu cầu | Chuỗi bước tự động chuẩn | Cổng phê duyệt (`APPROVAL`) | Tiêu chí xác minh hoàn tất (`VERIFICATION`) |
|:---|:---|:---|:---|:---|
| `tpl-incident-v1` | Sự cố (`INCIDENT`) | Tiếp nhận → Phân loại P1/P2 → Chẩn đoán AI → Tạo/cập nhật phiếu kỹ thuật → Xác minh → Kết thúc | Bắt buộc nếu độ rủi ro `HIGH`/`CRITICAL` | Đọc lại trạng thái ticket/log xác nhận hệ thống phục hồi |
| `tpl-change-request-v1` | Thay đổi (`CHANGE`) | Tiếp nhận → Phân loại → Phân tích ảnh hưởng → **Phê duyệt Quản lý/ATTT** → Thực thi kết nối → Xác minh → Kết thúc | **Bắt buộc** (kiểm soát 7 yếu tố + SoD) | Xác nhận cấu hình mới đã áp dụng và không vi phạm phạm vi cho phép |
| `tpl-service-request-v1` | Dịch vụ (`SERVICE_REQUEST`) | Tiếp nhận → Phân loại → Thực thi cấp quyền/hỗ trợ → Xác minh → Kết thúc | Tự động chèn nếu phát hiện bất thường/Prompt Injection (`REQ-SV-0006`) | Xác nhận tài khoản đích nhận đủ quyền hạn đúng yêu cầu |
| `tpl-customer-onboarding-v1` | Tiếp nhận mới (`ONBOARDING`) | Tiếp nhận từ Kinh doanh → Khởi tạo không gian dự án cô lập → Tách việc Kỹ thuật/DevOps/CSKH → Xác minh bàn giao → Kết thúc | Theo chính sách từng gói triển khai | Xác nhận khách hàng đã kích hoạt lời mời & truy cập thành công dự án |
| `tpl-internal-task-v1` | Nội bộ (`INTERNAL_TASK`) | Tiếp nhận từ Ban Giám đốc/Quản lý → Phân bổ đầu việc liên phòng ban → Tổng hợp tiến độ → Xác minh → Kết thúc | Không bắt buộc trừ khi chạm dữ liệu nhạy cảm | Tất cả phòng ban liên quan báo cáo hoàn tất đầu việc |
| **Personal Safe Flow** | Cá nhân (`/personal/*`) | Bắt đầu → Phân tích AI nội dung → Xác nhận việc cá nhân (Kanban) / Nhắc lịch → Kiểm chứng hoàn tất → Hoàn tất | Tự động hỏi chủ sở hữu nếu tác vụ có rủi ro | Chủ workspace xác nhận kết quả đầu việc trong lịch sử cá nhân |
