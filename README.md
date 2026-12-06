<div align="center">

<img src="docs/assets/vadiras-hero-banner.svg" alt="VADIRAS FLOW — Nền tảng Điều phối & Tự động hóa Quy trình Doanh nghiệp Hỗ trợ AI" width="100%" />

<br />
<br />

[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel_Production-0F172A?style=for-the-badge&logo=vercel&logoColor=white)](https://vadiras-flow-nu.vercel.app/)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 18 + Vite](https://img.shields.io/badge/React_18-Vite_6-2563EB?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![PostgreSQL + Neon](https://img.shields.io/badge/PostgreSQL_16-Neon_%2F_pgvector-336791?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Temporal](https://img.shields.io/badge/Temporal-1.25-18181B?style=for-the-badge&logo=temporal&logoColor=white)](https://temporal.io/)
[![Docker Compose](https://img.shields.io/badge/Docker-8_D%E1%BB%8Bch_v%E1%BB%A5-2496ED?style=for-the-badge&logo=docker&logoColor=white)](docker-compose.yml)

<br />

**VADIRAS FLOW** là nền tảng **điều phối và tự động hóa quy trình doanh nghiệp có sự hỗ trợ của AI**, giúp chuyển đổi các luồng xử lý rời rạc qua email, chat và bảng tính thành quy trình chuẩn hóa, minh bạch và kiểm soát chặt chẽ từ đầu đến cuối.

> **AI đề xuất — Bộ chính sách cấp phép — Quy trình thực thi bền vững — Bộ máy xác minh chứng minh bằng bằng chứng thực tế.**

[Tổng quan](#2-tổng-quan-nền-tảng) ·
[Năng lực cốt lõi](#3-năng-lực-cốt-lõi) ·
[Cách thức vận hành](#4-cách-thức-vận-hành) ·
[Kiến trúc hệ thống](#5-kiến-trúc-hệ-thống) ·
[Tính năng nổi bật](#6-tính-năng-nổi-bật) ·
[Cấu trúc kho mã](#7-cấu-trúc-kho-mã-nguồn) ·
[Khởi chạy nhanh](#8-hướng-dẫn-khởi-chạy-nhanh) ·
[Lộ trình & Đóng góp](#9-lộ-trình-phát-triển--đóng-góp)

</div>

---

## 2. Tổng quan Nền tảng

Trong vận hành thực tế, các yêu cầu sự cố, thay đổi hệ thống, bàn giao khách hàng hay tác vụ liên phòng ban thường bị phân mảnh qua nhiều kênh liên lạc thủ công — dẫn đến chậm trễ SLA, lộ dữ liệu nhạy cảm, phê duyệt thiếu kiểm soát và không có bằng chứng xác minh khi đóng việc.

**VADIRAS FLOW** hợp nhất toàn bộ vòng đời xử lý trên một nền tảng duy nhất với **3 không gian làm việc cô lập hoàn toàn**:

| Không gian làm việc | Đối tượng sử dụng | Giá trị mang lại |
| :--- | :--- | :--- |
| **Doanh nghiệp (Business)** | Ban Giám đốc, Quản lý phòng ban, Kỹ sư, DevOps, Bảo mật, CSKH, Kinh doanh | Điều phối yêu cầu đa phòng ban, dựng quy trình trực quan (DAG), kiểm soát phê duyệt rủi ro cao, giám sát SLA và nhật ký kiểm toán bất biến. |
| **Dự án Khách hàng (Customer Portal)** | Đại diện khách hàng doanh nghiệp được mời theo từng dự án | Gửi yêu cầu và theo dõi tiến độ minh bạch theo từng dự án; tự động tách biệt tuyệt đối ghi chú nội bộ và dữ liệu giữa các khách hàng khác nhau. |
| **Cá nhân (Personal Workspace)** | Cá nhân độc lập hoặc người dùng đa ngữ cảnh | Tự động hóa công việc cá nhân bằng AI (tóm tắt, tách đầu việc Kanban, bộ nhớ riêng tư, quy trình cá nhân an toàn), tách biệt hoàn toàn với dữ liệu doanh nghiệp. |

---

## 3. Năng lực Cốt lõi

<table>
  <tr>
    <td width="33%" valign="top">
      <h4>🛡️ Tiếp nhận &amp; Bảo vệ Đầu vào</h4>
      Tự động che thông tin nhạy cảm (PII như email, số điện thoại) trước khi đưa vào AI, đồng thời phát hiện và gắn cờ các mẫu tấn công <em>Prompt Injection</em> ngay tại cổng tiếp nhận.
    </td>
    <td width="33%" valign="top">
      <h4>🤖 Nhóm 9 Trợ lý AI Đa vai trò</h4>
      Phân tích yêu cầu, truy xuất kho tri thức, đề xuất sơ đồ quy trình và phản biện rủi ro có giới hạn vòng lặp (tối đa 4 tác vụ song song / 2 vòng), hỗ trợ linh hoạt Mock, Gemini và OpenAI-compatible.
    </td>
    <td width="33%" valign="top">
      <h4>🔀 Điều phối Quy trình DAG Bền vững</h4>
      Ngôn ngữ mô tả quy trình 12 loại bước với bộ kiểm định 7 tầng, khóa bất biến bằng SHA-256 và thực thi bền vững qua Temporal (kèm chế độ Local Runner dự phòng trên serverless).
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <h4>🔐 Quản trị Rủi ro &amp; Phê duyệt 7 Yếu tố</h4>
      Phân tầng rủi ro từ <code>LOW</code> đến <code>CRITICAL</code>. Cổng phê duyệt khóa chặt 7 tham số (tổ chức, phiên bản, bước, mã băm tham số, phạm vi, chính sách, thời hạn) và cấm người đề xuất tự duyệt.
    </td>
    <td width="33%" valign="top">
      <h4>✅ Xác minh Bằng chứng &amp; Kiểm toán</h4>
      Đọc đối chiếu ngược trạng thái trên hệ thống đích (như GitHub Issues) trước khi kết luận hoàn thành; mọi hành động đều được ghi nhận vào nhật ký kiểm toán chỉ thêm mới (append-only).
    </td>
    <td width="33%" valign="top">
      <h4>📡 Giám sát Thời gian thực &amp; SLA</h4>
      Hàng đợi giao dịch Outbox phát sự kiện SSE theo từng lượt chạy, tự động theo dõi tuân thủ SLA 4 cấp độ và cung cấp bộ chỉ số vận hành theo phòng ban, chi phí AI và trợ lý.
    </td>
  </tr>
</table>

---

## 4. Cách thức Vận hành

Mỗi yêu cầu đi qua **6 giai đoạn tự động hóa khép kín**, đảm bảo AI chỉ đề xuất và hệ thống chỉ thực thi khi thỏa mãn đầy đủ điều kiện an toàn:

```mermaid
flowchart LR
    S1["1. Tiếp nhận & Bảo vệ (PII / Injection)"]
    S2["2. Phân tích AI Swarm (Phân loại / DAG)"]
    S3["3. Kiểm định 7 Tầng (Khóa SHA-256)"]
    S4["4. Chính sách & Phê duyệt (7 Yếu tố)"]
    S5["5. Thực thi Bền vững (Temporal / Local)"]
    S6["6. Xác minh & Kiểm toán (SSE / SLA)"]

    S1 --> S2 --> S3 --> S4 --> S5 --> S6
```

1. **Tiếp nhận & Bảo vệ:** Người dùng (nội bộ hoặc khách hàng) gửi yêu cầu. Hệ thống tự động ẩn PII, kiểm tra dấu hiệu can thiệp câu lệnh và chống trùng lặp bằng `Idempotency-Key`.
2. **Phân tích AI & Tri thức:** Nhóm trợ lý AI phân loại yêu cầu (`INCIDENT`, `CHANGE`, `SERVICE_REQUEST`, `ONBOARDING`, `INTERNAL_TASK`), đối chiếu bộ nhớ tri thức và đề xuất phương án quy trình.
3. **Kiểm định & Niêm phong:** Sơ đồ quy trình đi qua 7 tầng kiểm tra (cấu trúc, luồng dữ liệu, quyền, năng lực, rủi ro, tài nguyên, xác minh) trước khi ban hành và niêm phong bằng `content_hash`.
4. **Kiểm soát Rủi ro & Phê duyệt:** Nếu thao tác có rủi ro cao hoặc vượt ngưỡng chính sách, quy trình tự động tạm dừng tại Cổng Phê duyệt và yêu cầu người có thẩm quyền khác phê duyệt.
5. **Thực thi Bền vững:** Động cơ điều phối chạy song song các nhánh tác vụ nhân sự và bộ kết nối hệ thống ngoài (GitHub App / Mock), hỗ trợ tạm dừng, tiếp tục, hủy hoặc lập lại quy trình có kiểm soát.
6. **Xác minh & Quan sát:** Bộ máy xác minh đối chiếu kết quả thực tế từ hệ thống đích, ghi nhận nhật ký kiểm toán bất biến và phát cập nhật trực tiếp qua SSE tới giao diện người dùng.

---

## 5. Kiến trúc Hệ thống

**VADIRAS FLOW** được tổ chức theo **5 tầng kiến trúc tách biệt trách nhiệm**, cho phép chạy linh hoạt trên **Serverless Cloud (Vercel + Neon PostgreSQL)** hoặc **Full-Stack Docker Compose (8 dịch vụ)** mà không thay đổi logic nghiệp vụ:

```mermaid
flowchart TB
    subgraph UX["1. Tầng Trải nghiệm Người dùng (React 18 + Vite + React Flow)"]
        direction LR
        BIZ["Không gian Doanh nghiệp (Business)"]
        CUST["Cổng Dự án Khách hàng (Customer)"]
        PERS["Không gian Cá nhân (Personal)"]
    end

    subgraph CTRL["2. Tầng Kiểm soát Vận hành & Cổng API (FastAPI)"]
        direction LR
        GW["API Gateway & RBAC (JWT / Argon2id)"]
        GUARD["Bảo vệ Đầu vào (Che PII & Chặn Injection)"]
        GOV["Chính sách Rủi ro & Phê duyệt 7 Yếu tố"]
    end

    subgraph CORE["3. Tầng Trí tuệ AI & Điều phối Quy trình"]
        direction LR
        AI["AI Swarm 9 Vai trò (Mock / Gemini / OpenAI)"]
        DSL["Workflow DSL v1 (Kiểm định 7 Tầng & SHA-256)"]
        EXEC["Động cơ Thực thi (Temporal / Local Runner)"]
        AI --> DSL --> EXEC
    end

    subgraph DATA["4. Tầng Tích hợp, Xác minh & Quản trị Dữ liệu"]
        direction LR
        CONN["Connectors (GitHub App / Mock & Webhook)"]
        VER["Xác minh Bằng chứng & Nhật ký Kiểm toán"]
        OBS["Outbox Worker, SSE Thời gian thực & SLA"]
    end

    subgraph INFRA["5. Tầng Lưu trữ & Hạ tầng Triển khai"]
        direction LR
        PG[("PostgreSQL 16 (Neon Cloud / Docker pgvector)")]
        MEM["Bộ nhớ Ngữ nghĩa & Dữ liệu Cô lập Đa tổ chức"]
        DEPLOY["Hạ tầng (Vercel Edge+Serverless · Docker · GitHub Actions CI)"]
    end

    BIZ & CUST & PERS --> GW
    GW --> GUARD --> GOV
    GOV --> AI
    GOV --> EXEC
    EXEC --> CONN
    EXEC --> VER
    EXEC --> OBS
    CONN & VER & OBS --> PG
    AI -.-> MEM
    MEM --- PG
```

### Phân tách Trách nhiệm 5 Tầng Kiến trúc

| Tầng kiến trúc | Vai trò & Trách nhiệm cốt lõi |
| :--- | :--- |
| **1. Trải nghiệm Người dùng** | Giao diện SPA thống nhất cho 3 không gian cô lập (`Business`, `Customer`, `Personal`), trình dựng quy trình kéo-thả trực quan, bảng Kanban và luồng cập nhật SSE thời gian thực. |
| **2. Kiểm soát Vận hành & Bảo mật** | Xác thực JWT + Argon2id, kiểm tra phân quyền RBAC theo tổ chức/dự án, ẩn PII, phát hiện Prompt Injection, áp dụng chính sách rủi ro và cổng phê duyệt ràng buộc 7 yếu tố. |
| **3. Trí tuệ AI & Điều phối Quy trình** | Nhóm 9 trợ lý AI phân tích yêu cầu và đề xuất sơ đồ DAG có giới hạn vòng lặp; bộ kiểm định 7 tầng niêm phong phiên bản bất biến trước khi giao cho Temporal hoặc Local Runner thực thi. |
| **4. Tích hợp & Quản trị Dữ liệu** | Kết nối hệ thống ngoài có chống trùng lặp (`Idempotency-Key`, chữ ký Webhook HMAC-SHA256), đọc đối chiếu xác minh kết quả thực tế, ghi nhật ký kiểm toán chỉ thêm mới và tính SLA. |
| **5. Lưu trữ & Hạ tầng** | Cơ sở dữ liệu PostgreSQL 16 (Neon Serverless trên Production hoặc pgvector trên Docker), bộ nhớ tri thức ngữ nghĩa có kiểm duyệt thăng hạng, tự động kiểm thử & triển khai qua Vercel và GitHub Actions. |

### Công nghệ sử dụng

| Tầng | Công nghệ chính trong kho mã |
| :--- | :--- |
| **Giao diện (Frontend)** | React 18, TypeScript, Vite 6, Tailwind CSS, React Router 6, React Flow (`@xyflow/react`), Framer Motion, Lucide Icons |
| **Máy chủ API (Backend)** | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2 (Async), Alembic, Argon2id, PyJWT |
| **Điều phối & Bất đồng bộ** | Temporal 1.25 (`temporalio`), Local Workflow Runner (Serverless fallback), Outbox Event Worker, Server-Sent Events (SSE) |
| **Cơ sở dữ liệu & Tri thức** | PostgreSQL 16 (`asyncpg`), Neon Serverless Postgres, `pgvector` (PostgreSQL Docker), SQLite (`aiosqlite` cho phát triển cục bộ) |
| **Tích hợp & Kiểm thử** | GitHub App (JWT RS256 + Webhook HMAC-SHA256), Mailpit SMTP (Docker), Pytest & Pytest-Asyncio |
| **Triển khai & Tự động hóa** | Vercel (Edge CDN + Python Serverless Function), Docker & Docker Compose (8 dịch vụ), Render Blueprint, GitHub Actions CI/CD |

---

## 6. Tính năng Nổi bật

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/report_images/01_dashboard.png" alt="Bảng điều khiển doanh nghiệp và giám sát SLA" width="100%" />
      <p align="center"><strong>Bảng điều khiển Doanh nghiệp &amp; SLA</strong><br/>Theo dõi tổng quan yêu cầu, tỷ lệ tuân thủ SLA, khối lượng phòng ban và hoạt động toàn tổ chức theo thời gian thực.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/report_images/03_req_customer_p1_ai.png" alt="Tiếp nhận sự cố P1 và phân tích AI" width="100%" />
      <p align="center"><strong>Tiếp nhận Sự cố P1 &amp; Phân tích AI</strong><br/>Tự động ẩn PII, phân loại mức độ nghiêm trọng, đề xuất phòng ban xử lý và tóm tắt nguyên nhân từ kho tri thức.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/report_images/06_workflow_run_sse.png" alt="Điều phối quy trình DAG và SSE thời gian thực" width="100%" />
      <p align="center"><strong>Trình chạy Quy trình DAG &amp; SSE Trực tiếp</strong><br/>Theo dõi từng bước thực thi, trạng thái phê duyệt, đầu ra bằng chứng và sự kiện trực tiếp theo từng lượt chạy.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/report_images/05_req_injection_test.png" alt="Phát hiện và chặn Prompt Injection" width="100%" />
      <p align="center"><strong>Phòng vệ Đầu vào &amp; Chặn Prompt Injection</strong><br/>Gắn cờ tức thì các nội dung có dấu hiệu thao túng AI hoặc leo thang đặc quyền, khóa chặt mọi hành động tự động.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/report_images/08_customer_portal.png" alt="Cổng dự án khách hàng cô lập" width="100%" />
      <p align="center"><strong>Cổng Dự án Khách hàng Cô lập</strong><br/>Khách hàng theo dõi tiến độ yêu cầu minh bạch theo từng dự án mà không lộ dữ liệu nội bộ hay dự án của đối tác khác.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/report_images/09_personal_ai.png" alt="Không gian cá nhân với trợ lý AI riêng tư" width="100%" />
      <p align="center"><strong>Không gian Cá nhân &amp; Trợ lý AI Riêng tư</strong><br/>Tự động tách đầu việc Kanban, quản lý bộ nhớ cá nhân và chạy quy trình an toàn hoàn toàn tách biệt khỏi dữ liệu tổ chức.</p>
    </td>
  </tr>
</table>

---

## 7. Cấu trúc Kho mã nguồn

```text
VADIRAS-FLOW/
├── api/                         # Điểm vào Serverless Function trên Vercel (api/index.py)
├── app/
│   ├── main.py                  # Khởi tạo FastAPI, lifespan auto-bootstrap, CORS & xử lý lỗi
│   ├── api/                     # Tuyến kiểm tra sức khỏe (/health/*) và bộ định tuyến /api/v1/*
│   ├── core/                    # Cấu hình môi trường, bảo mật JWT/Argon2id, logging & correlation ID
│   ├── db/                      # Kết nối Async SQLAlchemy, bootstrap CSDL & deterministic demo UUID
│   └── modules/                 # 12 phân hệ nghiệp vụ độc lập
│       ├── identity/            # Định danh, đa tổ chức, phòng ban, RBAC & xác minh email
│       ├── requests/            # Tiếp nhận 5 loại yêu cầu, che PII, chặn injection & tác vụ nhân sự
│       ├── ai_intelligence/     # Nhóm 9 trợ lý AI, bộ cung cấp Mock / Gemini / OpenAI-compat
│       ├── workflows/           # Workflow DSL v1, bộ kiểm định 7 tầng, chấm điểm & khóa SHA-256
│       ├── governance/          # Phân tầng rủi ro, bộ chính sách, ToolBroker & phê duyệt 7 yếu tố
│       ├── runtime/             # Temporal Workflow/Worker, Local Runner fallback & máy trạng thái
│       ├── connectors/          # GitHub App (RS256) / Mock Connector, Webhook Inbox & Reconciler
│       ├── verification/        # Bộ máy xác minh bằng chứng thực tế & nhật ký kiểm toán chỉ thêm mới
│       ├── memory/              # Bộ nhớ ngữ nghĩa đa tầng & cổng kiểm duyệt thăng hạng tri thức
│       ├── observability/       # Outbox Worker, SSE thời gian thực, SLA & 7 nhóm thống kê
│       ├── projects/            # Quản trị Dự án Business, lời mời thành viên & Cổng Khách hàng
│       └── personal/            # Không gian Cá nhân độc lập, Kanban, AI cá nhân & xuất dữ liệu
├── frontend/                    # Ứng dụng web React 18 + TypeScript + Vite + Tailwind + React Flow
├── alembic/                     # 12 bản di trú lược đồ CSDL (0001–0012)
├── data/                        # Dữ liệu mẫu (4 tổ chức demo) & 5 mẫu quy trình chuẩn JSON
├── prompts/                     # Bộ câu lệnh chuẩn hóa cho nhóm 9 trợ lý AI (swarm_v1.json)
├── scripts/                     # Công cụ nạp dữ liệu mẫu & kiểm tra toàn trình (check_stack.py)
├── tests/                       # Bộ kiểm thử tự động (unit, integration, security, e2e)
├── docs/                        # Tài liệu kịch bản, kiến trúc, hướng dẫn triển khai & ảnh minh họa
├── .github/workflows/ci.yml     # GitHub Actions CI: kiểm thử Backend, Frontend & build Docker
├── docker-compose.yml           # Cụm 8 dịch vụ Full-Stack chạy cục bộ bằng Docker
├── Dockerfile                   # Ảnh đóng gói Backend Python 3.12 (API + Temporal/Outbox Workers)
├── vercel.json                  # Cấu hình triển khai Full-Stack CDN + Serverless trên Vercel
└── render.yaml                  # Bản thiết kế triển khai Docker + PostgreSQL 1 chạm trên Render
```

---

## 8. Hướng dẫn Khởi chạy Nhanh

### Cách 1: Trải nghiệm trực tuyến ngay (Không cần cài đặt)

Hệ thống đã được triển khai tự động trên **Vercel + Neon PostgreSQL**:
- **Ứng dụng web:** [https://vadiras-flow-nu.vercel.app/](https://vadiras-flow-nu.vercel.app/)
- **Kiểm tra sức khỏe API:** `/health/live` và `/health/ready`

### Cách 2: Chạy Full-Stack bằng Docker Compose (8 dịch vụ)

Yêu cầu: **Docker Desktop**. Cấu hình mặc định đã bật sẵn chế độ demo an toàn (không cần API key ngoài):

```bash
# Khởi chạy toàn bộ 8 dịch vụ (PostgreSQL 16 + pgvector, Mailpit, Temporal, Temporal UI, API, 2 Workers, Frontend Nginx)
docker compose up --build -d

# Kiểm tra trạng thái các container
docker compose ps
```

Sau khi khởi động thành công:
- **Giao diện Web (Frontend):** `http://localhost:5173`
- **Tài liệu API (Swagger UI):** `http://localhost:8000/docs`
- **Temporal Web UI:** `http://localhost:8080`
- **Mailpit Web UI (Hộp thư SMTP cục bộ):** `http://localhost:8025`

### Cách 3: Chạy cục bộ không cần Docker (Phát triển nhanh)

**Trên Windows (1 lệnh duy nhất):**
```powershell
.\start.ps1
```

**Trên macOS / Linux:**
```bash
# 1. Cài đặt và chạy Backend (Python 3.12+)
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-full.txt
alembic upgrade head
python -m scripts.seed_demo && python -m scripts.seed_demo_companies
TEMPORAL_LOCAL_FALLBACK_ENABLED=true uvicorn app.main:app --reload --port 8000

# 2. Chạy Frontend ở cửa sổ terminal thứ hai (Node.js 22+)
npm --prefix frontend ci
npm --prefix frontend run dev
```

### Tài khoản Demo dựng sẵn

Hệ thống tự động nạp sẵn **4 tổ chức** với mật khẩu thử nghiệm chung **`VadirasDemo#2026`**:

| Tổ chức | Mã đăng nhập quản trị | Phạm vi dữ liệu mẫu |
| :--- | :--- | :--- |
| **Công ty TNHH Phần mềm Sao Việt** | `SVT-M-0001` | 8 phòng ban, 19 nhân sự, 2 khách hàng, 6 yêu cầu (`REQ-SV-0001`..`0006`), 5 quy trình |
| **Công ty CP TMĐT Hải Âu** | `HAU-M-0001` | 7 phòng ban, 19 nhân sự, 2 khách hàng, 6 yêu cầu, 5 quy trình |
| **Công ty CP Tài chính Số An Phát** | `APH-M-0001` | 7 phòng ban, 18 nhân sự, 2 khách hàng, 6 yêu cầu, 5 quy trình |
| **Vadiras Demo Corp** | `VDR-M-0001` | 6 phòng ban, dữ liệu nền tảng chuẩn & chính sách SLA |

### Chạy bộ kiểm thử tự động

```bash
# Kiểm thử Backend (unit, integration, security, Vercel serverless runtime)
pytest tests/unit tests/security tests/test_ai_engine_mock.py tests/integration --ignore=tests/integration/test_temporal_workflow.py -q

# Kiểm tra kiểu dữ liệu & đóng gói Frontend
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

---

## 9. Lộ trình Phát triển & Đóng góp

### Lộ trình Phát triển

| Giai đoạn | Hạng mục chính | Trạng thái |
| :--- | :--- | :--- |
| **Giai đoạn 1 — Nền tảng Cốt lõi** | Kiến trúc 12 phân hệ, định danh đa tổ chức RBAC, tiếp nhận yêu cầu che PII/chặn Injection, 5 mẫu quy trình chuẩn. | ✅ Hoàn thành |
| **Giai đoạn 2 — AI, Quản trị & Thực thi** | Nhóm 9 trợ lý AI (Mock / Gemini / OpenAI-compat), kiểm định DAG 7 tầng, phê duyệt 7 yếu tố, Temporal & Local Runner, xác minh GitHub Issues. | ✅ Hoàn thành |
| **Giai đoạn 3 — 3 Không gian & Triển khai Cloud** | Giao diện React Flow hiện đại cho Business / Customer Portal / Personal Workspace, triển khai Vercel + Neon PostgreSQL, GitHub Actions CI & Docker. | ✅ Hoàn thành |
| **Giai đoạn 4 — Mở rộng Hệ sinh thái** | Mở rộng thêm các bộ kết nối doanh nghiệp (Jira, Slack/Webhook nâng cao), tối ưu tìm kiếm ngữ nghĩa quy mô lớn và bảng điều khiển phân tích chi phí AI nâng cao. | 🗓️ Kế hoạch |

### Tài liệu Tham khảo & Đóng góp

- **Kịch bản tự động hóa toàn diện:** [docs/MASTER_AUTOMATION_SCENARIO.md](docs/MASTER_AUTOMATION_SCENARIO.md)
- **Danh sách tổ chức & tài khoản demo:** [docs/DEMO_COMPANIES.md](docs/DEMO_COMPANIES.md)
- **Sổ tay vận hành demo:** [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md)
- **Hướng dẫn triển khai Vercel & GitHub Issues thật:** [docs/DEPLOY_VERCEL_AND_GITHUB_ISSUES.md](docs/DEPLOY_VERCEL_AND_GITHUB_ISSUES.md)

Mọi đóng góp đều được hoan nghênh: vui lòng tạo nhánh mới từ `main`, đảm bảo toàn bộ kiểm thử Backend (`pytest`) và Frontend (`typecheck` & `build`) vượt qua thành công trước khi gửi **Pull Request**.
