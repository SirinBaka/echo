# ECHORICAL — Healing Garden

ECHORICAL hỗ trợ quy trình Lọ cảm xúc → Studio giáo viên → Botanical Letters. Chế độ kết nối API lưu hồ sơ và thư giữa các phiên. Chế độ kết nối API cũng lưu lịch tư vấn, cảm xúc, nhật ký, khu vườn và thiệp theo phiên khách. Chế độ demo vẫn giữ dữ liệu trong tab.

## Chạy luồng tư vấn trên máy

Dùng Node.js 22.18 trở lên và npm. Mở hai terminal trong thư mục của dự án.

```powershell
npm ci
npm run api:seed
npm run api
```

Ở terminal thứ hai:

```powershell
npm run dev:consultation
```

Mở [ECHORICAL](http://localhost:5174). Thử với hai cửa sổ trình duyệt riêng, chẳng hạn một cửa sổ thường và một cửa sổ ẩn danh.

| Vai trò | Email thử nghiệm | Lối vào |
| --- | --- | --- |
| Học sinh | Không cần đăng nhập | Lọ 1 hoặc Hộp thư |
| Giáo viên | teacher@example.test | Studio |

Mật khẩu tài khoản giáo viên mẫu là `Echorical-local-2026!`. Script seed chỉ tạo dữ liệu hư cấu trong cơ sở dữ liệu local. Tắt API trước khi chạy lại seed với cùng một thư mục PGlite.

Học sinh mở Lọ 1 trực tiếp và nhận một phiên khách lưu trong cookie khi gửi hồ sơ đầu tiên. Dùng cùng trình duyệt để xem lại thư, kể cả sau khi tải trang. Khi xóa cookie, đổi trình duyệt hoặc cookie hết hạn, phiên khách cũ không còn truy cập được. Cookie có thời hạn 180 ngày. Mã LTV chỉ để đối chiếu hồ sơ.

Luồng thử gồm gửi Lọ 1 với tùy chọn ẩn danh, mở hồ sơ trong Studio, tiếp nhận, gửi hồi âm, mở lá thư phía học sinh rồi viết tiếp. Tải lại hai cửa sổ để kiểm tra lưu dữ liệu. Hàng “Quá 24 giờ chưa phản hồi” còn có một hồ sơ mẫu trong chế độ demo.

Để chạy frontend demo, dùng `npm run dev`. Để tạo bản production demo, dùng `npm run build`. Để tạo bản kết nối API tới `dist-consultation/`, dùng `npm run build:consultation`.

## PostgreSQL, tài khoản và API

Sao chép `.env.example` sang `.env.local` nếu cần tùy chỉnh. Với PostgreSQL, đặt `DATABASE_URL` và bật HTTPS khi triển khai. Cung cấp frontend và `/api/v1` dưới cùng origin, chuyển tuyến API về tiến trình Node chạy liên tục. Bản Netlify/Vercel mặc định của repo là frontend demo. Cơ sở dữ liệu local dùng PostgreSQL thông qua PGlite. Khi khởi động, `server/db.mjs` áp dụng migration có phiên bản trong một transaction. Migration đầu tiên tương thích với schema đã có.

Đặt `GUEST_SCHOOL` trùng với nhóm của giáo viên phụ trách để định tuyến hồ sơ khách. Mặc định local là `local-demo`, cùng nhóm với giáo viên được tạo từ script seed.

### Tạo tài khoản giáo viên từ `.env`

Điền các biến sau trong tệp `.env` ở thư mục dự án. Mật khẩu dài từ 12 đến 192 ký tự. Có thể để trống email công vụ nếu chưa dùng Gmail tích hợp.

```dotenv
ACCOUNT_ROLE=teacher
ACCOUNT_NAME="Tên giáo viên"
ACCOUNT_EMAIL=giaovien@example.test
ACCOUNT_PASSWORD=
ACCOUNT_SCHOOL=local-demo
ACCOUNT_OFFICE_EMAIL=
```

Đặt `ACCOUNT_SCHOOL` trùng với `GUEST_SCHOOL`. Chạy `npm run account:create` một lần, rồi đăng nhập tại [Studio giáo viên](http://localhost:5174/teacher/login). Nếu đang chạy API với PGlite, hãy dừng API trước khi tạo tài khoản và khởi động lại sau đó. Lệnh tạo sẽ báo nếu email đã tồn tại và giữ nguyên tài khoản hiện có.

Các lệnh API, worker, seed và tạo tài khoản đọc cả `.env` và `.env.local`. Biến từ terminal hoặc dịch vụ triển khai có ưu tiên cao nhất, tiếp đến là `.env.local`, rồi đến `.env`. Sau khi tạo xong có thể xóa `ACCOUNT_PASSWORD` khỏi tệp vì hệ thống đã lưu bản băm trong cơ sở dữ liệu. Khi triển khai, đặt mật khẩu trong secrets của môi trường.

- `/api/v1/session` quản lý phiên đăng nhập.
- `/api/v1/cases` và `/cases/:id` quản lý tạo, đọc và tiếp nhận theo quyền.
- `/cases/:id/messages` và `/cases/:id/read` lưu thư và mốc đã đọc.

Danh sách Studio trong mỗi đơn vị cung cấp metadata cho hồ sơ chưa tiếp nhận và hồ sơ mình đang phụ trách. Trước khi tiếp nhận, chi tiết biểu mẫu, ghi chú và thư vẫn bị giới hạn. Mã LTV dùng để tra cứu. Nội dung tư vấn không ghi ra log hoặc LocalStorage.

## Gmail công vụ

1. Dùng một hộp Gmail tích hợp chuyên dụng, khác tài khoản Gmail giáo viên nhận thông báo. Bật Gmail API và cấp OAuth cho hộp tích hợp với hai quyền `gmail.send` và `gmail.readonly`. Lưu refresh token và secret trên máy chủ. [Tài liệu Google về OAuth](https://developers.google.com/workspace/gmail/api/auth/web-server)
2. Tạo một nhãn Gmail cho các email Reply gửi về địa chỉ cộng của hộp tích hợp, theo dạng `mailbox+<mã>@domain`. Dùng bộ lọc Gmail chỉ gắn nhãn cho luồng đó. Đặt ID của nhãn, không dùng tên hiển thị, vào `GMAIL_INBOX_LABEL`. Đặt `GMAIL_MAILBOX` là địa chỉ chính của hộp tích hợp và cung cấp `MAIL_REPLY_SECRET` ngẫu nhiên ít nhất 32 ký tự. [Tài liệu Google về nhãn Gmail](https://developers.google.com/workspace/gmail/api/guides/labels)
3. Gán `ACCOUNT_OFFICE_EMAIL` cho tài khoản Studio có quyền. Hệ thống gửi email cho giáo viên được phân công, hoặc cho một giáo viên có email công vụ đang hoạt động trong cùng đơn vị khi hồ sơ chưa được tiếp nhận. Hồi âm qua Gmail có thể tiếp nhận một hồ sơ chưa được phân công. Khi cần địa chỉ nhận cố định cho hàng chờ, cấp một email công vụ phụ trách tiếp nhận cho đơn vị.
4. Dùng một hồ sơ hư cấu để kiểm tra đồng bộ qua Gmail API: gửi email, bấm Reply từ tài khoản đã cấp quyền, xác nhận lá thư xuất hiện trong Studio và hộp thư học sinh. Cơ chế đồng bộ yêu cầu email có xác thực Gmail DMARC, địa chỉ From của tài khoản công vụ, mã Reply còn hiệu lực và tham chiếu tới đúng email đã phát. Thư thiếu xác minh hoặc không tách được nội dung nên gửi lại qua Studio.

Worker chạy định kỳ mỗi 30 giây. Với PostgreSQL dùng chung, có thể đặt `RUN_WORKER=0` ở tiến trình API và chạy `npm run worker` riêng. Worker dùng sự kiện lưu trong PostgreSQL và danh sách thư riêng của Gmail. Gmail chậm hoặc lỗi không chặn việc lưu thư trong Studio. Hàng chờ Studio tính từ mốc chờ trong hồ sơ. Tác vụ nhắc gửi ở mốc 24, 48 và 72 giờ, tối đa ba email trong một lượt chờ. Nếu dịch vụ ngừng chạy qua nhiều mốc, chỉ nhắc mốc mới nhất đã đến. Hồi âm xác minh thành công chấm dứt lượt. Đặt giáo viên trực có Gmail công vụ tại Admin để nhận nhắc cho hồ sơ chưa phân công. Với lỗi giữa lúc Gmail nhận lệnh và API nhận kết quả, worker kiểm tra lại thư đã gửi qua Message-ID trước khi thử lại.

## Tìm nơi hỗ trợ và mẫu phản hồi

- Học sinh mở **Tìm nơi hỗ trợ** tại trang Thông tin hỗ trợ. Các liên kết cố định dẫn đến Lọ 1, Lọ 4, Botanical Letters, lịch tư vấn hoặc trang hỗ trợ.
- Giáo viên mở **Mẫu phản hồi nhanh** trong cuộc trò chuyện Studio, chọn mẫu để chèn vào ô soạn thư và có thể chỉnh nội dung trước khi gửi.

## Admin, nội dung và lịch

Mở [Admin](http://localhost:5174/admin). Chạy `npm run api:seed` trước khi mở API để tạo `admin@example.test` và `editor@example.test` local với mật khẩu đã liệt kê phía trên. Khi đã chọn `GUEST_SCHOOL` khác, các tài khoản mới được seed vào đơn vị đó. Trong môi trường triển khai, tạo Admin ban đầu bằng `npm run account:create` và biến bảo mật. Admin chỉ quản lý đơn vị của mình, còn biên tập viên chỉ truy cập CMS và hàng duyệt.

CMS dùng các slug `home`, `about`, `support`, `privacy` cho trang công khai. Quản trị viên hoặc biên tập viên tạo bản nháp, xem trước rồi xuất bản. Bài Ánh sáng nhỏ có sự đồng ý chia sẻ mới xuất hiện trong hàng kiểm duyệt. Lịch giữ chỗ pending tối đa 24 giờ và tự hết hạn sớm hơn nếu khung giờ bắt đầu. Học sinh và giáo viên quản lý yêu cầu từ trang lịch tương ứng.

Email nhắc lịch tư vấn dùng hàng đợi riêng và Gmail công vụ của giáo viên phụ trách. Đặt `APPOINTMENT_MAIL_ENABLED=1` trên API và worker ở môi trường thử với hộp thư thử trước. Tạo và xác nhận một lịch cách hiện tại dưới 24 giờ để kiểm tra gửi trong lượt worker tiếp theo. Xem kết quả tại **Admin → Gmail → Email nhắc lịch tư vấn**. Cờ này mặc định tắt.

## Kiểm tra và phạm vi triển khai

```powershell
npm run test:api
npm run typecheck
npm run build
npm run build:consultation
```

Bài kiểm tra API dùng PGlite và bộ gửi Gmail giả. Các biến Gmail cần được cấu hình bằng thông tin của đơn vị trước khi kiểm tra dịch vụ thật. Bảo vệ biến môi trường, sao lưu cơ sở dữ liệu và xác định quy trình lưu giữ dữ liệu trước khi sử dụng hồ sơ học sinh thật.

Các mô-đun mở rộng bật theo cấu hình máy chủ và cần bản build Consultation. Xem [báo cáo triển khai ECHO 360 và cấu hình staging](ECHO_360_REPORT.md). Thông báo Gmail hoạt động riêng với Gmail Reply. Bật `GMAIL_REPLY_ENABLED=1` sau khi phê duyệt quy trình và cấu hình nhãn hộp thư, Gmail OAuth và `MAIL_REPLY_SECRET`.

## Bật Điều phối hỗ trợ trong staging

1. Dùng cơ sở dữ liệu staging có dữ liệu hư cấu và cho API áp dụng migration 014. Dùng cùng origin HTTPS cho giao diện, API và service worker.
2. Bật `ECHO_JOURNEY_ENABLED=1` và `SMART_QUEUE_ENABLED=1` để kiểm tra luồng liên kết ẩn danh và hàng đợi. `SMART_QUEUE_AGING_MINUTES` mặc định là 1440 phút.
3. Bật `SAFETY_DETECTION_ENABLED=1` với Safety Center đã phê duyệt và `SAFETY_RULES_JSON` được đơn vị duyệt. Quy tắc chỉ gắn cờ cho giáo viên xem xét.
4. Bật `URGENT_SUPPORT_ENABLED=1`, `URGENT_WORKFLOW_APPROVED=1` và đặt `URGENT_TEACHER_EMAIL` là tài khoản giáo viên hoạt động của đơn vị. `URGENT_REMINDER_MINUTES` mặc định 30 phút, tối đa ba lần nhắc trước khi xác nhận. Khi chưa có người được cấp quyền, API không báo đã nhận yêu cầu.
5. Bật `SUPPORT_BACKGROUND_NOTIFICATIONS_ENABLED=1` với VAPID, quyền trình duyệt và worker đang chạy. Kết nối Gmail công vụ để có kênh dự phòng cho yêu cầu gấp. Nhắc thư chưa đọc mặc định tắt cho từng học sinh, có thể bật trong cài đặt Hộp thư.
6. Xác minh các kênh trợ giúp và người trực trước khi mở tính năng ở môi trường thật.

# echo
