# Kịch bản build luồng Business/Customer

> Tài liệu bàn giao cho backend triển khai trên nhánh `feat/backend-platform-v1`.
> Phạm vi của tài liệu này là yêu cầu, thứ tự và tiêu chí nghiệm thu; chưa bao gồm thay đổi mã nguồn.

## Mục tiêu

Tách quyền truy cập Customer theo từng project, giữ tương thích dữ liệu cũ trong lúc chuyển đổi, và cho phép người dùng nhận lời mời sau khi đăng nhập. Business quản lý project và thành viên; Customer chỉ xem và thao tác dữ liệu trong project mà họ tham gia.

## Quy tắc sản phẩm đã chốt

1. Mỗi `Project` thuộc một `org_id` và một `customer_account_ref`. `customer_account_ref` bắt buộc, cố định sau khi project có thành viên.
2. Phạm vi Customer gắn với `project_id`. Hai project của cùng một khách hàng vẫn là hai phạm vi tách biệt.
3. `ProjectMember` là quan hệ riêng, không tạo `Membership` cấp tổ chức cho Customer. Người vừa là nhân viên vừa là Customer có thể dùng cả hai ngữ cảnh qua các dependency khác nhau.
4. Client không tự gửi `org_id` hoặc `customer_account_ref` để quyết định quyền. Backend lấy các giá trị này từ project đã xác thực.
5. Lời mời chỉ xuất hiện trong mục Thông báo sau khi người dùng đăng nhập. Chỉ liệt kê hoặc chấp nhận khi email đã xác minh khớp chính xác sau khi `trim` và chuyển chữ thường; không chuẩn hóa alias Gmail.
6. Email xác minh tài khoản là luồng riêng. Không gửi email mời ở phạm vi MVP; lời mời được tra cứu trong ứng dụng sau đăng nhập.
7. Endpoint nội bộ vẫn yêu cầu `Membership`. Có `ProjectMember` không cấp quyền nội bộ.
8. API trả `404` nếu người dùng không thuộc project để tránh tiết lộ project hoặc request tồn tại.

## Kịch bản và thứ tự triển khai

| Giai đoạn                    | Kịch bản backend                                         | Công việc chính                                                                                                                                                                                                                         | Tiêu chí hoàn tất                                                                                                                             |
| ---------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Khảo sát và hợp đồng      | Backend rà soát trước khi thay đổi dữ liệu               | Đối chiếu model, migration, API Customer hiện tại; thống kê request thiếu `customer_account_ref`, Customer hiện có, các luồng comment/clarification/evidence/file; chốt quyền tạo project, mời, thu hồi, gỡ thành viên và đóng project. | Có danh sách module/file bị tác động, số liệu backfill, API contract và vai trò được phép quản lý project.                                    |
| 1. Xác minh email            | Người dùng đăng ký/đăng nhập nhưng chưa xác minh email   | Thêm `email_verified_at` và token dùng một lần, có hạn; gửi, xác minh và gửi lại email; đổi email thì email mới phải xác minh lại. Tái sử dụng cho Personal nếu phù hợp kiến trúc hiện có.                                              | Email chưa xác minh không thấy/không nhận được lời mời; người dùng cũ có đường xác minh; token hết hạn hoặc đã dùng không thể dùng lại.       |
| 2. Project và backfill       | Dữ liệu Customer cũ được chuyển sang project             | Tạo `Project`, `ProjectMember`, `ProjectInvitation`; thêm `requests.project_id` nullable; tạo project mặc định cho mỗi cặp `(org_id, customer_account_ref)`; gán request và tạo ProjectMember cho Customer cũ.                          | Migration lặp lại an toàn; báo cáo số request/member đã gán; dữ liệu thiếu khách hàng đi vào project cách ly không có Customer member.        |
| 3. Cưỡng chế project scope   | Customer truy cập request trong một project cụ thể       | Tạo dependency dùng chung: xác thực user → ProjectMember active → Project active → trả scope lấy từ DB. Áp dụng cho request, comment, clarification, evidence, download/signed URL và storage key. Kiểm tra project của request cha.    | Truy cập project khác trả 404; việc gỡ member hoặc đóng project chặn từ request kế tiếp; user chỉ có ProjectMember không gọi được API nội bộ. |
| 4. Project và invitation API | Business mời Customer; Customer phản hồi trong Thông báo | API quản lý project, invitation, member và trạng thái project; API liệt kê/đánh dấu đã xem/chấp nhận/từ chối lời mời; chỉ trả lời mời sau đăng nhập theo email đã xác minh.                                                             | Business chỉ thao tác khi có quyền; Customer không thể gửi customer/org scope tùy ý; trạng thái và mã lỗi nhất quán.                          |
| 5. Bắt buộc `project_id`     | Mọi request Customer đã nằm trong project                | Sau khi backfill và kiểm tra dữ liệu, đặt `requests.project_id NOT NULL`; loại bỏ đường truy cập Customer cũ dựa riêng trên `customer_account_ref`. Triển khai qua feature flag/staging trước.                                          | Không còn request Customer bị bỏ trống project; mọi đường Customer đều qua project scope; có phương án rollback migration.                    |
| 6. Kiểm thử và bàn giao      | Backend sẵn sàng cho frontend Business/Customer          | Chạy kiểm thử tích hợp, kiểm tra migration trên dữ liệu mẫu/staging, cập nhật API docs và ví dụ lỗi. Frontend có thể tích hợp mock từ giai đoạn 4.                                                                                      | Các ca kiểm thử bắt buộc bên dưới đạt; API contract được công bố; không còn lỗi truy cập chéo.                                                |

## API contract dự kiến

Tên đường dẫn dưới đây là đề xuất để thống nhất trong giai đoạn 0; backend cần giữ quy ước router hiện có của repo.

| Nhóm                         | Thao tác cần có                                                                  | Yêu cầu bảo mật                                                                                                                                          |
| ---------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Business projects            | Liệt kê/tạo project; đóng hoặc lưu trữ project                                   | Membership và quyền quản lý đã được backend xác định; chỉ Business gửi `customer_account_ref` khi tạo project.                                           |
| Business invitations         | Tạo/gia hạn, liệt kê pending, thu hồi lời mời                                    | Email lưu dạng trim + lowercase; unique pending theo `(project_id, invited_email)`; chặn project đã đóng.                                                |
| Business members             | Liệt kê/gỡ thành viên project                                                    | Gỡ thành viên đổi trạng thái ProjectMember; quyền mất hiệu lực ở request tiếp theo; không xóa Membership cấp tổ chức vì Customer không có Membership đó. |
| Customer notifications       | Liệt kê lời mời phù hợp, đánh dấu đã xem                                         | Chỉ sau đăng nhập; chỉ email đã xác minh khớp mới thấy. Chưa xác minh thì trả danh sách rỗng cùng cờ/gợi ý xác minh, không tiết lộ lời mời.              |
| Customer invitation response | Chấp nhận hoặc từ chối                                                           | Chấp nhận phải kiểm tra lại trong transaction: lời mời pending, chưa hết hạn, email verified khớp và project active.                                     |
| Customer project workspace   | Liệt kê project đã tham gia; request/comment/clarification/evidence theo project | Mọi endpoint nhận `project_id` và đi qua cùng dependency scope; không tin `org_id`, `customer_account_ref` hay quyền do client gửi.                      |
| Email verification           | Gửi lại/xác minh email                                                           | Token dùng một lần, lưu hash, có hạn; không ghi token thô vào log.                                                                                       |

## Trạng thái và xử lý lời mời

Trạng thái: `pending`, `accepted`, `declined`, `revoked`, `expired`.

| Tình huống                          | Kết quả API                                                                            |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| Email chưa xác minh hoặc không khớp | `404` / `NOT_FOUND`; không tiết lộ lời mời có tồn tại.                                 |
| Đã thu hồi                          | `INVITATION_REVOKED`; UI làm mới Thông báo.                                            |
| Hết hạn                             | `INVITATION_EXPIRED`; UI làm mới Thông báo.                                            |
| Project đã đóng/lưu trữ             | `PROJECT_UNAVAILABLE`.                                                                 |
| Chấp nhận lặp bởi cùng user         | Thành công idempotent.                                                                 |
| Từ chối lời mời đã hết hạn          | Idempotent, không trả lỗi nghiệp vụ gây nhiễu.                                         |
| Người từng bị gỡ được mời lại       | Kích hoạt lại ProjectMember cũ, cập nhật role và `joined_at`; không tạo bản ghi trùng. |

### Quy tắc transaction và cạnh tranh

- Khi tạo lời mời, trong transaction đổi invitation `pending` đã hết hạn thành `expired` trước khi insert. Nếu unique partial index báo trùng, xử lý như invitation đang còn hiệu lực: gia hạn hoặc trả bản ghi hiện có.
- Khi chấp nhận, thao tác ghi phải có điều kiện `status = pending`, `expires_at > now()`, email verified khớp và project active. Cùng transaction tạo hoặc tái kích hoạt ProjectMember.
- Thu hồi và chấp nhận đồng thời phải chỉ có một thao tác thắng; thao tác còn lại trả trạng thái phù hợp.
- Hết hạn được quyết định bằng `expires_at` ngay ở truy vấn/chấp nhận. Job dọn dữ liệu không phải cơ chế bảo mật.
- Unique partial index dự kiến: `(project_id, invited_email) WHERE status = 'pending'`.

## Backfill và migration

1. Thống kê trước: request theo `(org_id, customer_account_ref)`, Customer hiện tại, request thiếu/không khớp khách hàng, các cặp bị trùng hoặc bất thường.
2. Tạo project mặc định theo từng cặp tổ chức/khách hàng; tạo một project cách ly cho dữ liệu không gán được, không có Customer member.
3. Gán request cũ vào project tương ứng; tạo ProjectMember cho Customer cũ để duy trì phạm vi truy cập hợp lệ.
4. Chạy migration ở chế độ tương thích: `project_id` nullable trước, kiểm tra và sửa dữ liệu, sau đó mới đặt `NOT NULL`.
5. Migration backfill phải idempotent, có số liệu trước/sau và kế hoạch rollback. Không tự cấp Membership nội bộ cho Customer.

## Bộ kiểm thử bắt buộc

- Email chưa xác minh không liệt kê hoặc chấp nhận lời mời; email xác minh sai không thấy lời mời.
- Backfill giữ quyền Customer cũ đúng project; dữ liệu không gán được chỉ nhân viên có quyền mới xem được.
- Truy cập chéo giữa hai project của cùng một khách hàng: list, detail, comment, clarification, evidence và URL tải tệp đều bị chặn.
- User chỉ có ProjectMember gọi API nội bộ bị từ chối; người có cả Membership và ProjectMember vẫn dùng đúng hai ngữ cảnh.
- Gỡ ProjectMember hoặc đóng project làm request kế tiếp bị chặn.
- Mời lại sau khi hết hạn; hai request mời đồng thời; mời lại người từng bị gỡ.
- Race thu hồi/chấp nhận và project đóng/chấp nhận.
- Chấp nhận lặp, từ chối lặp và từ chối lời mời đã hết hạn có kết quả idempotent.
- Upload, download, signed URL và truy cập object storage (nếu đã được triển khai trong repo) đều xác thực project scope; không có đường truy cập trực tiếp bỏ qua dependency.

## Phụ thuộc và quyết định cần chốt ở giai đoạn 0

- Vai trò/quyền cụ thể được phép tạo project, mời, thu hồi, gỡ member và đóng project. Mặc định an toàn đề xuất: quyền quản trị Business được cấp rõ qua permission, không suy ra từ tên role phía frontend.
- Repo hiện có email provider nào và cấu hình gửi email xác minh ở môi trường triển khai ra sao. Không gửi email lời mời trong MVP; chỉ gửi email xác minh tài khoản.
- Các API evidence/file/signed URL thực tế đang có. Nếu chưa có endpoint lưu/tải tệp, ghi nhận là ngoài phạm vi hiện tại; không giả định một đường dẫn đã tồn tại.
- Chiến lược xử lý request thiếu `customer_account_ref` và tên/trạng thái project cách ly.
- Quy ước API, lỗi và feature flag phù hợp với cấu trúc hiện có của `feat/backend-platform-v1`.

## Điều kiện bàn giao cho frontend

- Backend công bố API contract và permission/scopes trả về sau đăng nhập.
- Business UI chỉ gọi thao tác project/invitation/member được cấp quyền.
- Customer UI chỉ hiện lời mời trong Thông báo sau đăng nhập; người chưa xác minh chỉ thấy hướng dẫn xác minh email.
- Khi nhận `INVITATION_REVOKED`, `INVITATION_EXPIRED` hoặc `PROJECT_UNAVAILABLE`, UI hiển thị thông báo ngắn và tải lại danh sách.
- UI không suy quyền từ email, mã công ty, mã phòng ban hoặc `customer_account_ref`.
