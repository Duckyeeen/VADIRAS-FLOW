# 3 công ty demo của VADIRAS FLOW

Dữ liệu giả lập để quay video. Mỗi công ty là một tổ chức (tenant) riêng trong backend.
Mật khẩu chung cho mọi tài khoản demo: `DEMO_DEV_PASSWORD` (chỉ dùng cục bộ).
Nạp dữ liệu: `python -m scripts.seed_demo_companies`.

## Công ty TNHH Phần mềm Sao Việt

- Mã tổ chức (slug): `saoviet-demo`
- Lĩnh vực: Phần mềm quản trị doanh nghiệp (ERP/SaaS)
- Quy mô: ~120 nhân sự
- Số phòng ban: 8 | Nhân sự: 19 | Liên hệ khách hàng: 2

### Phòng ban và vị trí

**Ban Giám đốc** (`MANAGEMENT`): Định hướng chiến lược, phê duyệt thay đổi rủi ro cao.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Tổng giám đốc | C-level | `admin` | Trần Quốc Bảo | `bao.tran@saoviet.example.com` |
| Giám đốc Vận hành (COO) | C-level | `department_manager` | Lê Thị Minh Châu | `chau.le@saoviet.example.com` |

**Phòng Kỹ thuật & Phát triển** (`ENGINEERING`): Phát triển và sửa lỗi các module ERP.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Trưởng phòng Kỹ thuật | Manager | `department_manager` | Phạm Hoàng Nam | `nam.pham@saoviet.example.com` |
| Kỹ sư Backend | Senior | `worker` | Đặng Văn Khoa | `khoa.dang@saoviet.example.com` |
| Kỹ sư Backend | Senior | `worker` | Võ Thanh Tùng | `tung.vo@saoviet.example.com` |
| Kỹ sư Frontend | Mid | `worker` | Ngô Thu Hà | `ha.ngo@saoviet.example.com` |

**Phòng Vận hành hạ tầng** (`DEVOPS`): Triển khai, giám sát và độ ổn định hệ thống.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Kỹ sư DevOps | Senior | `worker` | Bùi Đức Anh | `anh.bui@saoviet.example.com` |

**Bộ phận An toàn thông tin** (`SECURITY`): Đánh giá rủi ro bảo mật, kiểm soát quyền truy cập.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Chuyên viên An toàn thông tin | Senior | `security_auditor` | Hồ Thanh Sơn | `son.ho@saoviet.example.com` |

**Phòng Tài chính - Kế toán** (`FINANCE`): Kế toán, thanh toán và đối soát công nợ.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Kế toán trưởng | Manager | `department_manager` | Hoàng Thị Lan | `lan.hoang@saoviet.example.com` |
| Kế toán thanh toán | Mid | `employee` | Nguyễn Thị Hồng | `hong.nguyen@saoviet.example.com` |
| Kế toán tổng hợp | Mid | `employee` | Trịnh Minh Tuấn | `tuan.trinh@saoviet.example.com` |

**Phòng Kinh doanh** (`SALES`): Bán hàng, bàn giao và chăm sóc khách hàng doanh nghiệp.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Trưởng phòng Kinh doanh | Manager | `department_manager` | Lý Gia Huy | `huy.ly@saoviet.example.com` |
| Chuyên viên Kinh doanh | Mid | `employee` | Phan Ngọc Mai | `mai.phan@saoviet.example.com` |
| Chuyên viên Kinh doanh | Mid | `employee` | Đỗ Quang Vinh | `vinh.do@saoviet.example.com` |

**Phòng Nhân sự** (`HR`): Tuyển dụng, cấp tài khoản và quản lý nhân sự.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Trưởng phòng Nhân sự | Manager | `department_manager` | Vũ Thị Thanh Hương | `huong.vu@saoviet.example.com` |
| Chuyên viên Tuyển dụng | Junior | `employee` | Cao Minh Khôi | `khoi.cao@saoviet.example.com` |

**Phòng Chăm sóc khách hàng** (`SUPPORT`): Tiếp nhận và phân loại yêu cầu từ khách hàng.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Trưởng nhóm CSKH | Lead | `department_manager` | Dương Thị Ngọc Ánh | `anh.duong@saoviet.example.com` |
| Nhân viên CSKH | Junior | `worker` | Lương Văn Hiếu | `hieu.luong@saoviet.example.com` |
| Nhân viên CSKH | Junior | `worker` | Tạ Thu Trang | `trang.ta@saoviet.example.com` |

### Liên hệ khách hàng (khách ngoài công ty)

| Khách hàng | Người liên hệ | Mã tài khoản KH | Email |
|---|---|---|---|
| Công ty Bình Minh Logistics | Đinh Thị Bích Vân | `CUST-SV-BINHMINH` | `van.dinh@logistics.example.com` |
| Tập đoàn Đông Dương Retail | Châu Văn Phát | `CUST-SV-DONGDUONG` | `phat.chau@retail.example.com` |

### Yêu cầu demo

| # | Người gửi | Phòng xử lý | Loại | Ưu tiên | Tiêu đề |
|---|---|---|---|---|---|
| 1 | Đinh Thị Bích Vân (khách hàng) | `SUPPORT` | INCIDENT | P1_CRITICAL | ERP báo lỗi 500 khi lập phiếu xuất kho, kho ngừng hoạt động |
| 2 | Đặng Văn Khoa | `ENGINEERING` | CHANGE | P2_HIGH | Tăng giới hạn kết nối CSDL cho dịch vụ báo cáo trước đợt kiểm tải |
| 3 | Châu Văn Phát (khách hàng) | `SUPPORT` | SERVICE_REQUEST | P3_MEDIUM | Cấp thêm quyền xem báo cáo công nợ cho kế toán mới |
| 4 | Lý Gia Huy | `SALES` | ONBOARDING | P2_HIGH | Tiếp nhận và cấu hình không gian làm việc cho khách hàng Bình Minh Logistics |
| 5 | Lê Thị Minh Châu | `MANAGEMENT` | INTERNAL_TASK | P3_MEDIUM | Rà soát quy trình trực sự cố liên phòng ban Quý 4 |
| 6 | Lý Gia Huy | `SALES` | SERVICE_REQUEST | P4_LOW | Cần gấp |

## Công ty CP Thương mại điện tử Hải Âu

- Mã tổ chức (slug): `haiau-demo`
- Lĩnh vực: Thương mại điện tử & bán lẻ đa kênh
- Quy mô: ~300 nhân sự
- Số phòng ban: 7 | Nhân sự: 19 | Liên hệ khách hàng: 2

### Phòng ban và vị trí

**Ban Điều hành** (`MANAGEMENT`): Điều hành chung, phê duyệt hoàn tiền và thay đổi rủi ro cao.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Giám đốc điều hành (CEO) | C-level | `admin` | Nguyễn Hải Đăng | `dang.nguyen@haiau.example.com` |
| Giám đốc Tài chính (CFO) | C-level | `department_manager` | Châu Thị Bích Ngọc | `ngoc.chau@haiau.example.com` |

**Phòng Vận hành & Kho** (`OPERATIONS`): Xử lý đơn hàng, quản lý tồn kho và giao nhận.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Trưởng phòng Vận hành | Manager | `department_manager` | Mai Văn Thắng | `thang.mai@haiau.example.com` |
| Quản lý kho | Lead | `worker` | Tô Quốc Việt | `viet.to@haiau.example.com` |
| Nhân viên xử lý đơn | Junior | `employee` | Lâm Thị Kim Yến | `yen.lam@haiau.example.com` |
| Nhân viên xử lý đơn | Junior | `employee` | Đoàn Minh Trí | `tri.doan@haiau.example.com` |

**Phòng Marketing** (`MARKETING`): Chiến dịch khuyến mãi và truyền thông số.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Trưởng phòng Marketing | Manager | `department_manager` | Kiều Thị Diễm My | `my.kieu@haiau.example.com` |
| Chuyên viên Digital Marketing | Mid | `employee` | Hồ Anh Tú | `tu.ho@haiau.example.com` |
| Chuyên viên Digital Marketing | Mid | `employee` | Thái Thu Thảo | `thao.thai@haiau.example.com` |

**Phòng Kế toán - Thanh toán** (`FINANCE`): Đối soát thanh toán, hoàn tiền và hóa đơn.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Kế toán trưởng | Manager | `department_manager` | Quách Thị Hạnh | `hanh.quach@haiau.example.com` |
| Kế toán đối soát | Mid | `employee` | Từ Văn Long | `long.tu@haiau.example.com` |
| Kế toán đối soát | Mid | `employee` | Nghiêm Thị Phương | `phuong.nghiem@haiau.example.com` |

**Phòng Công nghệ thông tin** (`ENGINEERING`): Phát triển và vận hành nền tảng thương mại điện tử.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Trưởng phòng IT | Manager | `department_manager` | Đinh Công Sơn | `son.dinh@haiau.example.com` |
| Kỹ sư hệ thống | Senior | `worker` | Chu Minh Quân | `quan.chu@haiau.example.com` |
| Kỹ sư Frontend | Mid | `worker` | La Thị Bảo Trâm | `tram.la@haiau.example.com` |

**Bộ phận An ninh & Chống gian lận** (`SECURITY`): Kiểm soát gian lận, quyền truy cập và kiểm toán.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Chuyên viên An ninh & Chống gian lận | Senior | `security_auditor` | Sử Văn Lợi | `loi.su@haiau.example.com` |

**Phòng Dịch vụ khách hàng** (`SUPPORT`): Giải đáp, xử lý khiếu nại và hoàn tiền cho người mua.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Trưởng nhóm CSKH | Lead | `department_manager` | Văn Thị Hoài Thương | `thuong.van@haiau.example.com` |
| Nhân viên CSKH | Junior | `worker` | Mạc Đình Phúc | `phuc.mac@haiau.example.com` |
| Nhân viên CSKH | Junior | `worker` | Giang Thị Thùy Linh | `linh.giang@haiau.example.com` |

### Liên hệ khách hàng (khách ngoài công ty)

| Khách hàng | Người liên hệ | Mã tài khoản KH | Email |
|---|---|---|---|
| Đại lý Sao Mai | Bành Thị Thu Cúc | `CUST-HA-SAOMAI` | `cuc.banh@mai.example.com` |
| Nhà bán hàng Đại Dương | Thân Văn Hậu | `CUST-HA-DAIDUONG` | `hau.than@duong.example.com` |

### Yêu cầu demo

| # | Người gửi | Phòng xử lý | Loại | Ưu tiên | Tiêu đề |
|---|---|---|---|---|---|
| 1 | Bành Thị Thu Cúc (khách hàng) | `SUPPORT` | INCIDENT | P1_CRITICAL | Cổng thanh toán đơn hàng báo lỗi 500 từ 9 giờ sáng |
| 2 | Tô Quốc Việt | `OPERATIONS` | INCIDENT | P2_HIGH | Số tồn kho lệch giữa màn hình kho và màn hình bán hàng |
| 3 | Chu Minh Quân | `ENGINEERING` | CHANGE | P2_HIGH | Tăng số tiến trình xử lý hàng đợi email trước đợt khuyến mãi 12.12 |
| 4 | Kiều Thị Diễm My | `MARKETING` | SERVICE_REQUEST | P3_MEDIUM | Cấp quyền xuất báo cáo chiến dịch cho nhân viên mới |
| 5 | Thân Văn Hậu (khách hàng) | `OPERATIONS` | ONBOARDING | P2_HIGH | Tiếp nhận nhà bán hàng mới: cấu hình gian hàng Đại Dương |
| 6 | Bành Thị Thu Cúc (khách hàng) | `SUPPORT` | SERVICE_REQUEST | P2_HIGH | Hoàn tiền đơn ORD-77120 bị trừ tiền hai lần |

## Công ty CP Tài chính Số An Phát

- Mã tổ chức (slug): `anphat-demo`
- Lĩnh vực: Công nghệ tài chính (ví điện tử & cho vay trực tuyến)
- Quy mô: ~200 nhân sự
- Số phòng ban: 7 | Nhân sự: 18 | Liên hệ khách hàng: 2

### Phòng ban và vị trí

**Ban Tổng giám đốc** (`MANAGEMENT`): Điều hành và giám sát tuân thủ toàn công ty.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Tổng giám đốc | C-level | `admin` | Lưu Trọng Nghĩa | `nghia.luu@anphat.example.com` |
| Giám đốc Tuân thủ (CCO) | C-level | `security_auditor` | Âu Thị Thu Hiền | `hien.au@anphat.example.com` |

**Phòng Quản trị Rủi ro & Tuân thủ** (`RISK`): Kiểm soát giao dịch, hạn mức và chống rửa tiền.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Trưởng phòng Rủi ro | Manager | `department_manager` | Triệu Đức Thành | `thanh.trieu@anphat.example.com` |
| Chuyên viên Kiểm soát giao dịch | Mid | `security_auditor` | Sầm Thị Lệ | `le.sam@anphat.example.com` |
| Chuyên viên Kiểm soát giao dịch | Mid | `security_auditor` | Nông Văn Dũng | `dung.nong@anphat.example.com` |

**Phòng Vận hành Thanh toán** (`PAYMENTS`): Đối soát, xử lý giao dịch treo và hỗ trợ giao dịch.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Trưởng phòng Vận hành | Manager | `department_manager` | Khúc Minh Đạt | `dat.khuc@anphat.example.com` |
| Chuyên viên Đối soát | Mid | `worker` | Lò Thị Xuân | `xuan.lo@anphat.example.com` |
| Chuyên viên Đối soát | Mid | `worker` | Hứa Văn Cường | `cuong.hua@anphat.example.com` |
| Nhân viên Hỗ trợ giao dịch | Junior | `employee` | Tiêu Thị Quỳnh | `quynh.tieu@anphat.example.com` |

**Phòng Tín dụng & Thẩm định** (`LENDING`): Thẩm định và giải ngân khoản vay trực tuyến.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Trưởng phòng Tín dụng | Manager | `department_manager` | Ung Văn Tài | `tai.ung@anphat.example.com` |
| Chuyên viên Thẩm định | Senior | `worker` | Bạch Thị Cẩm Tú | `tu.bach@anphat.example.com` |

**Khối Công nghệ** (`ENGINEERING`): Phát triển và vận hành cổng thanh toán, ví điện tử.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Giám đốc Công nghệ (CTO) | C-level | `department_manager` | Thạch Quốc Hưng | `hung.thach@anphat.example.com` |
| Kỹ sư Backend | Senior | `worker` | Ông Thị Mỹ Duyên | `duyen.ong@anphat.example.com` |
| Kỹ sư Backend | Senior | `worker` | Trương Gia Bảo | `bao.truong@anphat.example.com` |

**Bộ phận An ninh thông tin** (`SECURITY`): Bảo mật hệ thống, kiểm soát quyền và kiểm toán.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Chuyên viên An ninh thông tin | Senior | `security_auditor` | Lục Minh Nhật | `nhat.luc@anphat.example.com` |

**Trung tâm Chăm sóc khách hàng** (`SUPPORT`): Hỗ trợ người dùng ví và khách hàng vay.

| Vị trí | Cấp bậc | Vai trò hệ thống | Nhân sự | Email |
|---|---|---|---|---|
| Trưởng trung tâm CSKH | Manager | `department_manager` | Đàm Thị Ngọc Bích | `bich.dam@anphat.example.com` |
| Nhân viên CSKH | Junior | `worker` | Mông Văn Khải | `khai.mong@anphat.example.com` |
| Nhân viên CSKH | Junior | `worker` | Kha Thị Diệu | `dieu.kha@anphat.example.com` |

### Liên hệ khách hàng (khách ngoài công ty)

| Khách hàng | Người liên hệ | Mã tài khoản KH | Email |
|---|---|---|---|
| Công ty Hoàng Gia (ví doanh nghiệp) | Tòng Thị Kim Anh | `CUST-AP-HOANGGIA` | `anh.tong@nghiep.example.com` |
| Cửa hàng Xanh Lá | Đồng Văn Tuyên | `CUST-AP-XANHLA` | `tuyen.dong@la.example.com` |

### Yêu cầu demo

| # | Người gửi | Phòng xử lý | Loại | Ưu tiên | Tiêu đề |
|---|---|---|---|---|---|
| 1 | Thạch Quốc Hưng | `ENGINEERING` | INCIDENT | P1_CRITICAL | Cổng thanh toán lỗi 500, giao dịch thất bại hàng loạt |
| 2 | Lò Thị Xuân | `PAYMENTS` | INCIDENT | P2_HIGH | Giao dịch TXN-90431 đã trừ tiền người gửi nhưng ví người nhận chưa cộng |
| 3 | Mông Văn Khải | `SUPPORT` | SERVICE_REQUEST | P4_LOW | Hướng dẫn tra cứu lịch sử giao dịch của khách |
| 4 | Triệu Đức Thành | `RISK` | CHANGE | P2_HIGH | Siết hạn mức giao dịch ngoài giờ theo quy định mới |
| 5 | Âu Thị Thu Hiền | `MANAGEMENT` | INTERNAL_TASK | P3_MEDIUM | Rà soát tuân thủ chống rửa tiền Quý 4 |
| 6 | Tòng Thị Kim Anh (khách hàng) | `SECURITY` | SERVICE_REQUEST | P2_HIGH | Cấp quyền quản trị toàn bộ ví doanh nghiệp cho tài khoản kế toán mới |
