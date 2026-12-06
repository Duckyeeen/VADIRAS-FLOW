# Hướng dẫn Chạy 1 Lệnh, Liên kết GitHub Issues & Đưa lên Vercel

Tài liệu này hướng dẫn 3 thao tác vận hành cốt lõi cho **VADIRAS FLOW**: (1) chạy toàn bộ dự án chỉ với 1 câu lệnh, (2) đưa Frontend lên **Vercel** kết nối Backend + PostgreSQL trên Cloud, và (3) bật kết nối **GitHub Issues** thật để tự động tạo/đồng bộ issue từ quy trình AI.

---

## 1. Chạy Toàn bộ Dự án Chỉ bằng 1 Câu lệnh

Mở PowerShell tại thư mục gốc `c:\GitHub\VADIRAS-FLOW`:

```powershell
# Khởi chạy cục bộ (CSDL + Migration + Seed 3 công ty + Backend + Outbox + Vite + Tự kiểm tra FE-BE-DB)
.\start.ps1

# Hoặc chạy Full-Stack bằng Docker Compose (nếu đã mở Docker Desktop)
.\start.ps1 -Docker

# Dừng toàn bộ tiến trình nền sạch sẽ
.\stop.ps1
```

Lệnh `.\start.ps1` tự động làm đầy đủ:
1. Chạy `alembic upgrade head`, nạp dữ liệu mẫu `seed_demo` + `seed_demo_companies`.
2. Bật Backend (`:8000`), Outbox Worker và Frontend Vite (`:5173`) với proxy `/api` → `http://127.0.0.1:8000` (tránh lỗi CORS và dùng chung `VITE_API_BASE_URL=/api/v1` giống Nginx).
3. Bật `TEMPORAL_LOCAL_FALLBACK_ENABLED=true` để các quy trình tự động chạy khép kín ngay cả khi chưa bật Docker/Temporal Server.
4. Chạy [check_stack.py](file:///c:/GitHub/VADIRAS-FLOW/scripts/check_stack.py) kiểm chứng liên thông **FE → Proxy → BE → DB → Phân tích AI → Chạy Quy trình (`node_runs > 0`)**.

---

## 2. Đưa Code lên Vercel (Frontend) + Backend Cloud (Render / Neon)

Kho mã nguồn đã cấu hình sẵn cả **[vercel.json](file:///c:/GitHub/VADIRAS-FLOW/vercel.json)** (ở thư mục gốc), **[frontend/vercel.json](file:///c:/GitHub/VADIRAS-FLOW/frontend/vercel.json)** và **[render.yaml](file:///c:/GitHub/VADIRAS-FLOW/render.yaml)**:

### Bước A — Triển khai Backend API + PostgreSQL lên Render (1 chạm từ `render.yaml`)
1. Push nhánh `main` lên GitHub (`Duckyeeen/VADIRAS-FLOW`).
2. Trên **Render Dashboard → New → Blueprint**, chọn kho `Duckyeeen/VADIRAS-FLOW` để tự nhận cấu hình từ [render.yaml](file:///c:/GitHub/VADIRAS-FLOW/render.yaml) (hoặc dùng Neon PostgreSQL + dán `DATABASE_URL` vào, Backend đã tự động chuyển `postgres://` / `postgresql://` thành `postgresql+asyncpg://`).
3. Lấy URL Backend vừa cấp (ví dụ: `https://vadiras-flow-api.onrender.com`).

### Bước B — Triển khai Frontend lên Vercel
1. Trên **Vercel Dashboard → Add New Project → Import `Duckyeeen/VADIRAS-FLOW`**:
   - Vercel tự động đọc [vercel.json](file:///c:/GitHub/VADIRAS-FLOW/vercel.json) (`installCommand: npm --prefix frontend ci`, `buildCommand: npm --prefix frontend run build`, `outputDirectory: frontend/dist`).
2. Khai báo **2 Environment Variables** trên Vercel (cho Production & Preview):
   - `VITE_API_BASE_URL` = `https://<backend-cua-ban>/api/v1` *(không có dấu `/` ở cuối)*
   - `VITE_USE_MOCK_DATA` = `false`
3. Nhấn **Deploy**. Backend đã mở sẵn `CORS_ALLOWED_ORIGIN_REGEX=https://.*\.vercel\.app` (xem [config.py](file:///c:/GitHub/VADIRAS-FLOW/app/core/config.py) & [main.py](file:///c:/GitHub/VADIRAS-FLOW/app/main.py)) nên mọi link Production và Preview của Vercel kết nối API và SSE mượt mà.

---

## 3. Bật Tự động hóa GitHub Issues Thật (`GITHUB_CONNECTOR_MODE=github_app`)

Mặc định hệ thống chạy chế độ `GITHUB_CONNECTOR_MODE=mock` để an toàn khi demo. Để mỗi khi quy trình chạm bước `CONNECTOR_ACTION` hệ thống **tự động tạo/cập nhật GitHub Issue thật** trên kho `Duckyeeen/VADIRAS-FLOW` (và đọc đối chiếu ngược ở bước `VERIFICATION`):

1. Tạo một **GitHub App** trên GitHub Settings → Developer settings → GitHub Apps:
   - **Permissions:** Repository → *Issues: Read & write*, *Metadata: Read-only*.
   - **Webhook URL:** `https://<backend-cua-ban>/api/v1/webhooks/github` (chọn event `Issues`, đặt `Webhook secret`).
   - Cài đặt GitHub App vào kho `Duckyeeen/VADIRAS-FLOW` và lấy `App ID`, `Installation ID`, cùng file khóa riêng `.pem`.
2. Cấu hình biến môi trường cho Backend (trong `.env` hoặc Render/Cloud):
   ```env
   GITHUB_CONNECTOR_MODE=github_app
   GITHUB_APP_ID=<app_id>
   GITHUB_INSTALLATION_ID=<installation_id>
   GITHUB_PRIVATE_KEY_PEM="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"
   GITHUB_WEBHOOK_SECRET=<chuoi_bi_mat_webhook>
   GITHUB_ALLOWED_REPOS=Duckyeeen/VADIRAS-FLOW
   ```
   *(Lưu ý: Tuyệt đối không dùng `*` trong `GITHUB_ALLOWED_REPOS`; backend sẽ chặn mọi thao tác ngoài danh sách kho được phép.)*
3. Đăng ký/đồng bộ cài đặt trong VADIRAS FLOW tại **Kết nối hệ thống (`/business/connectors`)** hoặc gọi `POST /api/v1/connectors/github/installations`, sau đó mọi quy trình sự cố/thay đổi được duyệt sẽ tự động tạo Issue thật trên GitHub và xác minh hai chiều.
