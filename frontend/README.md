# Frontend Thin UI — VADIRAS FLOW

Giao diện nhẹ (HTML5/CSS3/JavaScript thuần, không cần bước build phức tạp và không làm thay đổi bất kỳ tệp Backend nào) kết nối trực tiếp vào máy chủ API FastAPI (`/api/v1/*`) trên cổng `8000`.

## Gồm 3 màn hình tác nghiệp chính
1. **`index.html`** — Tiếp nhận 5 loại yêu cầu kèm `Idempotency-Key` & kiểm chứng ẩn PII, chạy Nhóm 9 Trợ lý AI phân tích, khởi chạy 5 mẫu quy trình đã ban hành lên **Temporal** và tra cứu **Bộ nhớ Tri thức `pgvector`**.
2. **`approval.html`** — Cổng phê duyệt rủi ro cao **HITL 7 yếu tố** (kiểm chứng chống tự duyệt `403 SELF_APPROVAL_FORBIDDEN`) và xử lý đầu việc con người (`human_tasks`: `claim` / `complete` / `block`).
3. **`dashboard.html`** — Bảng điều khiển chỉ số từ 7 API `/api/v1/metrics/*`, danh mục 9 trợ lý AI và **Nhật ký Kiểm toán chỉ ghi thêm (`/api/v1/audit-logs`)**.

## Cách chạy nhanh (đã khớp sẵn `CORS_ALLOWED_ORIGINS` của Backend)

Đảm bảo cụm Docker 6 dịch vụ (`docker compose up -d`) hoặc Backend đang chạy ở `http://localhost:8000`, sau đó mở giao diện ở cổng `5173`:

```bash
python3 -m http.server 5173 --directory frontend
```

Truy cập trình duyệt tại:
- **Tiếp nhận & Quy trình:** http://localhost:5173/index.html
- **Kiểm duyệt HITL & Tác vụ:** http://localhost:5173/approval.html
- **Thống kê & Kiểm toán:** http://localhost:5173/dashboard.html
