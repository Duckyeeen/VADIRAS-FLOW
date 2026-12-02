# Kịch bản backend: Personal cho người dùng cá nhân

> Tài liệu bàn giao backend trên nhánh feat/backend-platform-v1. Đây là kịch bản và tiêu chí nghiệm thu, không phải yêu cầu sửa code trong lượt này.

## Mục tiêu

Cho phép một người dùng tự tạo và sử dụng không gian Personal độc lập, không cần doanh nghiệp mời, không cần tổ chức hoặc Membership. Người dùng Personal có thể quản lý yêu cầu, tác vụ, workflow, phiên chạy và lịch sử của chính mình bằng platform core hiện có.

Tài khoản Personal không tự động trở thành Customer. Chỉ khi doanh nghiệp mời email đã xác minh vào một project và người dùng chấp nhận thì backend mới cấp thêm ngữ cảnh Customer tương ứng.

## Hiện trạng cần lưu ý trên nhánh đích

- Phân hệ identity hiện đăng nhập thông qua Membership đang hoạt động; login yêu cầu ngữ cảnh tổ chức.
- AuthenticatedActor và RefreshTokenSession hiện gắn với membership_id/organization_id.
- Request hiện gắn người tạo và người trao đổi bằng requester_membership_id/author_membership_id.
- Runtime contract và service hiện nhận started_by_membership_id hoặc actor.membership_id.
- Chưa có Personal module hoặc PersonalWorkspace trong nhánh feat/backend-platform-v1.

Backend cần rà soát đầy đủ các ràng buộc Membership trong requests, workflows, runtime, approvals, verification, audit, observability, AI memory và SSE trước khi chọn thiết kế. Không được chỉ thêm endpoint đăng ký mà bỏ sót các điểm kiểm tra scope này.

## Quy tắc sản phẩm

1. Một tài khoản User có thể có một không gian Personal riêng tư, không cần Organization, Department, Membership hay organization_slug.
2. Đăng ký Personal là tự phục vụ. Email phải được xác minh; mật khẩu được băm bằng cơ chế bảo mật hiện có.
3. Backend trả các ngữ cảnh thực sự user được phép dùng. UI không tự suy ra quyền từ email, tên miền hay dữ liệu client gửi.
4. Người chỉ có Personal context không xem được doanh nghiệp, phòng ban, thành viên, request hoặc dữ liệu của người khác.
5. Personal và Business dùng chung platform core: workflow DSL/validator, runtime, AI provider, governance, connector broker và observability; dữ liệu và quyền luôn được giới hạn theo scope.
6. Workflow hoặc tài nguyên dùng chung chỉ được chia sẻ qua một cơ chế chia sẻ riêng có cấp quyền rõ ràng. Mặc định mọi nội dung Personal là riêng tư.
7. AI agent là danh tính dịch vụ riêng. Agent chỉ được đọc dữ liệu Personal cần cho tác vụ, không được dùng quyền của người dùng ngoài grant đã cấp.
8. Hành động ghi ra dịch vụ ngoài hoặc có rủi ro phải qua xác nhận/approval theo policy; không để model tự quyết định quyền.
9. Personal không tự nhận quyền Customer. Ngữ cảnh Customer chỉ xuất hiện sau lời mời project hợp lệ và được user chấp nhận.

## Kịch bản người dùng

| Bước | Người dùng làm gì | Backend xử lý | Kết quả mong đợi |
|---|---|---|---|
| 1. Tạo tài khoản | Nhập họ tên, email, mật khẩu | Chuẩn hóa email; kiểm tra trùng; tạo User và PersonalWorkspace; tạo token xác minh dùng một lần, có hạn | Đăng ký không cần Membership; không tiết lộ email đã tồn tại qua thông báo phân biệt |
| 2. Xác minh email | Mở liên kết xác minh hoặc yêu cầu gửi lại | Kiểm tra hash token, thời hạn, trạng thái đã dùng; đánh dấu email verified một lần | Token cũ/hết hạn không dùng lại; gửi lại có giới hạn tốc độ |
| 3. Đăng nhập | Đăng nhập bằng email và mật khẩu | Xác thực User, trạng thái tài khoản và phiên; trả access/refresh token cùng danh sách context được phép | User chỉ có Personal thấy Personal; không cần chọn công ty |
| 4. Làm việc trong Personal | Tạo yêu cầu, task hoặc workflow; xem dashboard | Tạo dữ liệu với PersonalWorkspace scope lấy từ actor đã xác thực | Chỉ chủ workspace đọc/sửa; mọi API list/detail/action đều lọc cùng scope |
| 5. Dùng AI | Yêu cầu AI phân tích hoặc hỗ trợ tạo workflow | Làm sạch đầu vào, gọi provider qua giao diện chung, áp dụng policy/grant và lưu kết quả trong scope Personal | AI chỉ nhận dữ liệu cần thiết; log không chứa secret/token; kết quả có trạng thái và nguồn tham chiếu phù hợp |
| 6. Chạy workflow | Validate, lưu version, publish và chạy workflow | Dùng workflow validator và runtime thật; xác nhận quyền trước mỗi bước; phát sự kiện tiến độ đã lọc scope | Run có owner Personal; lỗi, retry, pause/cancel và SSE không lộ run của user khác |
| 7. Xem lịch sử | Tra cứu yêu cầu, phiên chạy và hoạt động của mình | Trả lịch sử theo PersonalWorkspace/user hiện tại | Chỉ lịch sử cá nhân; không trả audit nội bộ doanh nghiệp |
| 8. Đổi hoặc đóng tài khoản | Đổi mật khẩu, đăng xuất mọi phiên, yêu cầu xuất/xóa dữ liệu | Thu hồi refresh sessions; kiểm tra ownership; xử lý export/deletion theo chính sách lưu trữ | Quyền bị thu hồi ngay; không xóa nhầm dữ liệu Business/Customer nếu cùng User có nhiều context |

## Phạm vi dữ liệu và mô hình đề xuất

Tên bảng/cột dưới đây là đề xuất để backend đối chiếu với quy ước migration hiện có.

- PersonalWorkspace: một bản ghi mặc định cho một User, có owner_user_id duy nhất, trạng thái và thời điểm tạo/cập nhật.
- Mọi tài nguyên Personal cần có khóa scope có thể kiểm tra bằng khóa ngoại. Với Request, Workflow/Version, WorkflowRun, Task, Message, Attachment, Memory, Notification và SSE subscription, biểu diễn rõ chủ sở hữu Personal.
- Tài nguyên dùng chung giữa nhiều context phải có ràng buộc DB bảo đảm đúng một chủ sở hữu hợp lệ, ví dụ org membership, project membership hoặc personal workspace. Tránh chỉ dùng owner_type + owner_id mà không có kiểm tra toàn vẹn.
- Dữ liệu tổ chức hiện có giữ nguyên scope và hành vi; migration Personal không tự chuyển hoặc sao chép dữ liệu doanh nghiệp sang Personal.
- Nếu một User vừa có Personal vừa là nhân viên hoặc Customer, cùng một user_id được phép có nhiều context, nhưng mỗi request phải chạy trong đúng context đã xác thực.
- Bản ghi Personal mặc định không được gán Membership. Nếu schema hiện bắt buộc organization_id hoặc membership_id, cần thiết kế mở rộng nullable/cấu trúc scope mới với constraint an toàn và migration tương thích.

## API dự kiến

Giữ quy ước router hiện có; đường dẫn dưới đây là nhóm thao tác cần có, không phải yêu cầu khóa cứng tên URL.

| Nhóm API | Thao tác |
|---|---|
| Personal auth | Đăng ký, đăng nhập, refresh, logout, gửi lại xác minh, xác minh email, quên/đổi mật khẩu |
| Context | Xem hồ sơ hiện tại và danh sách context được cấp; chọn context khi có nhiều quyền hợp lệ |
| Personal workspace | Xem/cập nhật hồ sơ cá nhân và cài đặt workspace |
| Requests/tasks | Tạo, liệt kê, xem, cập nhật và trao đổi trong dữ liệu thuộc workspace |
| Workflows | Liệt kê node được phép, validate graph, tạo/sửa version, publish và quản lý workflow cá nhân |
| Runtime | Khởi chạy, xem trạng thái, nhận SSE, pause/resume/cancel nếu workflow và policy cho phép |
| AI | Gọi khả năng AI được cấp; trả kết quả có cấu trúc, trạng thái lỗi và usage phù hợp |
| History | Tra cứu hoạt động/request/run của chính người dùng |
| Account privacy | Xuất dữ liệu, đổi mật khẩu, thu hồi phiên, yêu cầu đóng/xóa tài khoản theo retention policy |

## Yêu cầu phân quyền

- Tạo một dependency/context Personal dùng chung; các service nhận actor scope rõ ràng thay vì tự đọc user_id hoặc workspace_id từ body.
- Workspace id lấy từ DB theo user đã xác thực; không tin workspace_id do client gửi để mở rộng quyền.
- Với một id tài nguyên không thuộc user, trả 404 cho endpoint đọc/sửa để không tiết lộ sự tồn tại.
- Endpoint Business tiếp tục yêu cầu Membership và permission nội bộ. Personal context không thể gọi endpoint nội bộ.
- Customer endpoint tiếp tục yêu cầu ProjectMember và project active. Personal context không tự cấp quyền Customer.
- Khi một User có nhiều context, token hoặc request phải xác định context đang hoạt động một cách rõ ràng; backend kiểm tra context ở mọi thao tác nhạy cảm.
- Kiểm tra quyền ở list, detail, update, delete, comments, attachments, signed URL, SSE, memory retrieval, run history và mọi tác vụ nền.
- Thao tác nền lưu owner scope bất biến lúc khởi chạy; worker không suy scope từ prompt hoặc dữ liệu client.

## Các giai đoạn build và nghiệm thu

| Giai đoạn | Công việc | Tiêu chí hoàn tất |
|---|---|---|
| 0. Khảo sát | Liệt kê nơi đang bắt buộc Membership/organization_id; chốt auth/context response, email verification, retention và chính sách xóa | Có bản đồ thay đổi module/schema/API và kế hoạch migration |
| 1. Tài khoản Personal | Thêm PersonalWorkspace, đăng ký tự phục vụ, xác minh email, refresh/logout và khôi phục mật khẩu | User không có Membership đăng ký, xác minh, đăng nhập, refresh và đăng xuất được |
| 2. Request và task | Thêm Personal ownership vào request/task/message; giữ response an toàn và phân loại nội dung | Personal CRUD hoạt động; test truy cập chéo giữa hai workspace trả 404 |
| 3. Workflow và runtime | Cho phép workflow/version/run có Personal scope; nối vào validator/runtime hiện có | Tạo, validate, publish, chạy và xem run thật trong Personal; worker/SSE lọc đúng owner |
| 4. AI và governance | Dùng chung provider/agent registry; giới hạn dữ liệu, tool grant và hành động rủi ro | Agent không thể truy cập org/project ngoài context; hành động ngoài được policy kiểm soát |
| 5. History và quyền riêng tư | Lịch sử cá nhân, thu hồi phiên, export/delete theo retention đã chốt | Lịch sử chỉ của chủ; thu hồi phiên có hiệu lực; export/delete không tác động context khác |
| 6. Phát hành | Migration tương thích, kiểm thử tích hợp và runbook | Business hiện hữu không đổi quyền; Personal mới chạy được trên staging; rollback được |

## Kiểm thử bắt buộc

- Đăng ký và đăng nhập thành công khi User không có Membership; email chưa xác minh không được dùng chức năng yêu cầu xác minh.
- Email trùng, token hết hạn, token dùng lại, gửi lại liên tục và khôi phục mật khẩu được xử lý an toàn.
- Personal user A không thể list/read/update/delete request, task, message, workflow, version, run, memory, attachment, signed URL hoặc SSE của user B.
- Thử gửi user_id, workspace_id, organization_id hoặc membership_id của người khác trong body/query không làm đổi scope.
- Personal-only user bị từ chối ở API Business; không được truy cập phòng ban, thành viên, audit nội bộ hoặc connector của tổ chức.
- User có nhiều context chuyển context hợp lệ được; quyền Customer chỉ có sau khi lời mời project được chấp nhận.
- Background worker, retry, pause/resume/cancel và SSE giữ đúng scope ban đầu.
- AI không nhận secret thô; tool call ngoài scope hoặc thiếu grant bị chặn; hành động rủi ro cần policy/approval phù hợp.
- Migration không thay đổi quyền hoặc dữ liệu của Membership, Business và Customer hiện hữu.
- Logout/thu hồi phiên làm refresh token cũ mất hiệu lực; khóa tài khoản chặn request tiếp theo.

## Điều kiện bàn giao frontend

- Backend trả rõ context khả dụng và quyền trong context đang chọn.
- Personal shell chỉ hiển thị dữ liệu, workflow, AI capability và lịch sử backend cho phép.
- Frontend không tự tạo role, không suy quyền từ domain email, không gửi organization/member scope để backend tin theo.
- API docs ghi rõ trạng thái email, lỗi xác thực, lỗi không có quyền và hành vi xóa/xuất dữ liệu.
