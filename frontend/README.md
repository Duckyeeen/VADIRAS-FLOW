# Frontend React + Vite — VADIRAS FLOW

Giao diện React 19 + Vite + TypeScript + Tailwind CSS v4 + Three.js kết nối trực tiếp tới Backend FastAPI (`http://localhost:8000`).

## Tính năng xác thực đã nối API thật
- **Business Login (`POST /api/v1/auth/login`):** Hỗ trợ đăng nhập theo định dạng mã `<MÃ_CÔNG_TY>-<MÃ_PHÒNG_BAN>-<MÃ_NHÂN_VIÊN>` (mã tổ chức `VDR`, 6 mã phòng ban 1 ký tự `S/E/D/C/P/M`, mã nhân viên `0001..0005`).
- **Personal Login / Register:** Kết nối `/api/v1/auth/personal/login`, `/api/v1/auth/personal/register` và `/api/v1/auth/login` (cho email khách hàng tổ chức).
- **Xác thực hồ sơ & quyền hạn thực tế từ CSDL (`GET /api/v1/auth/me` / `/api/v1/personal/me`).**

## Cách chạy cục bộ

```bash
cd frontend
npm install
npm run dev
```

Mở trình duyệt tại: **http://localhost:3000/** (đã trùng sẵn với `CORS_ALLOWED_ORIGINS` của cụm Docker Backend cổng `8000`).
