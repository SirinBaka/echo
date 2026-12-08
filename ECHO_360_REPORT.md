# ECHO 360 — Báo cáo triển khai và nghiệm thu

## Bổ sung Điều phối hỗ trợ

| Nhóm | Mức triển khai hiện tại | API và điểm nối |
| --- | --- | --- |
| Hồ sơ đồng hành | Mã ECHO ổn định theo tài khoản khách. Liên kết hồ sơ mới sau đồng ý, hồ sơ cũ chọn từng mục. Ẩn nhóm hồ sơ khỏi giáo viên khi tạm dừng | `/guest/journey`, `/guest/journey/cases/:code`, `/teacher/journeys`, `/teacher/journeys/:code` |
| Smart Queue và Sentinel | Một mục theo mã hồ sơ. Xếp ưu tiên P0–P3, tăng ưu tiên khi chờ lâu, lọc, tiếp nhận, lưu mốc theo dõi, đọc cờ Safety Center theo phân công | `/teacher/smart-queue`, `/teacher/smart-queue/:code/claim`, `PATCH /teacher/smart-queue/:code`, Safety Center |
| Yêu cầu gấp | Nhận qua web bằng phiên khách. Trạng thái hệ thống lưu và giáo viên tiếp nhận tách riêng. Nhắc có giới hạn và dừng lập lịch khi xác nhận | `/guest/urgent-support`, `PATCH /teacher/urgent-support/:code` |
| Thông báo nền | Một hàng đợi dựa trên bản ghi thông báo sẵn có. Worker kiểm tra lại phạm vi người nhận, chặn nhắc sau xác nhận hoặc đã đọc. Gmail là đường dự phòng cho yêu cầu gấp | `/guest/support-reminders`, Web Push hiện có, Gmail outbox, service worker |

[Migration 014](server/migrations/014-support-operations.sql) bổ sung định danh hành trình, các liên kết đã được đồng ý, điều khiển hàng đợi, yêu cầu gấp, tùy chọn nhắc và trạng thái xử lý Push trên bảng thông báo. Các bảng riêng tư mới dùng RLS mặc định từ chối với vai trò SQL không tin cậy. Quyền theo học sinh, trường và giáo viên được phân công được kiểm tra trong API. Khóa idempotency của hồ sơ tránh ghi lại một yêu cầu gửi lại. Nhắc gấp dùng khóa theo hồ sơ và lần nhắc. Một công việc Push chỉ được một worker nhận để hạn chế gửi trùng.

Tệp mới gồm `server/{journey,smart-queue,urgent-support,support-background,support-operations.test}.mjs`, `src/features/support-operations/` và `src/features/notifications/notificationRoute.ts`. Các điểm tích hợp thay đổi gồm `server/{app,cases,coordination,echo-features,mail,notifications,worker}.mjs`, `public/sw.js`, bộ định tuyến, phiên và công tắc giao diện, trang chủ, Hộp thư, Thông tin hỗ trợ, Dashboard, Safety Center, Notification Provider.

Kiểm thử local gồm 14 bài API, tích hợp, bảo mật và unit, có tình huống opt-in, liên kết chéo, sắp xếp hàng đợi, chống tạo trùng, quyền xác nhận, nhắc gấp, Gmail giả lập và điều hướng service worker. TypeScript và hai bản build web hoàn tất. Workspace chưa có cấu hình lint. Chưa nghiệm thu kênh Web Push trên thiết bị Windows và Gmail công vụ thực tế.

Nghiệm thu triển khai vẫn cần dữ liệu hư cấu trong staging, người phụ trách đã được nhà trường phê duyệt, quy tắc chuyên môn, cấu hình VAPID và Gmail, cùng kiểm tra thiết bị. Dòng thời gian dùng hồ sơ liên kết và không có bản ghi phiên chat độc lập để đưa vào. Kênh chuyển tuyến dự phòng cho yêu cầu gấp chưa cấu hình. Công việc Push được xử lý theo hướng gửi tối đa một lần. Nếu worker dừng giữa lúc xử lý, một thông báo có thể không đến thiết bị, trong khi bản ghi trong ứng dụng còn lưu. Xem [các bước kích hoạt](README.md#bật-điều-phối-hỗ-trợ-trong-staging).

## Kết quả audit

[Feature Inventory](FEATURE_INVENTORY.md) đối chiếu các route, dịch vụ, bảng và cấu hình ban đầu với các mô-đun mới. Kiến trúc hiện tại dùng React/Vite, Fastify và PostgreSQL hoặc PGlite cho local. Cookie `echo_session` xác thực tài khoản có đăng nhập. Cookie `echo_guest` truy cập hồ sơ khách. Studio phân quyền theo trường, người được phân công và trạng thái tiếp nhận.

Botanical Letters có thư hai chiều, mốc đã đọc, lịch sử và cập nhật SSE/polling. Workspace được cung cấp thiếu Anonymous Live Chat độc lập. Audit không tìm thấy route, phiên, engine hay bảng tin nhắn dành riêng cho tính năng này. Toolkit dùng chung bảng `messages`, màn hình đọc thư và bảng hội thoại trong Studio. Tích hợp vào phiên chat trực tiếp cần workspace hoặc nhánh chứa module đó. Garden Meetings dùng kho và lịch hẹn hiện có.

## Mô-đun, API và dữ liệu

| Mô-đun | Hành vi đã triển khai | API tương đối với `/api/v1` |
| --- | --- | --- |
| ECHO-ID | Tạo mã tùy chọn sau khi gửi hoặc từ Hộp thư. Khôi phục đổi mã, đóng phiên web cũ và thu hồi đăng ký Web Push cũ | `POST /guest/recovery/key`, `POST /guest/recovery` |
| Quyền chia sẻ | Ba mức, xem trước, đồng ý trước khi gửi hoặc cập nhật trong Hộp thư. Lịch sử chỉ lưu tên trường | `POST /guest/cases` với `privacy`, `PUT /guest/cases/:id/privacy` |
| Presence | Trạng thái thủ công, heartbeat, tuần hỗ trợ, ngày ngoại lệ, hiển thị ở trang chủ và trang giới thiệu. Nhiều khung trong ngày hỗ trợ giờ nghỉ | `GET /teacher-presence`, `GET/PUT /teacher/presence`, `POST /teacher/presence/heartbeat`, `PUT /teacher/presence/schedule` |
| Case Brief | Đọc chủ đề, nhu cầu, kênh, thời điểm, quyền riêng tư và trạng thái từ hồ sơ. Phiên bản gọn dùng metadata đã có trong danh sách | `GET /cases`, `GET /cases/:id` |
| Moonlit & tài nguyên | Điều hướng tự chọn, bài thở, grounding, ghi chú tạm thời, phối âm có hẹn giờ, bản nháp và công bố tài nguyên | `GET /support-resources`, `GET/POST /teacher/support-resources`, `PUT/PATCH /teacher/support-resources/:id` |
| Toolkit & Stress Scale | Giáo viên chủ động xem trước và gửi thẻ. Học sinh tự chọn trả lời thang 1–10 hoặc bỏ qua | `POST /cases/:id/support-cards`, `PUT /guest/cases/:id/support-cards/:messageId/response` |
| Reflection Lab | Phiếu trước và sau cùng thang 1–10, trường tự nguyện, kết quả theo hồ sơ. Trung bình tổng hợp cần ít nhất 5 mẫu và so sánh ghép cặp cần đủ hai điểm | `GET /teacher/reflection-analytics` |
| Safety Center | Quy tắc nội bộ có phiên bản, xử lý chữ hoa, dấu và các cụm loại trừ đã cấu hình. Hàng chờ và lịch sử giới hạn theo phân công | `GET /teacher/safety`, `PATCH /teacher/safety/:id`, `GET /teacher/safety/:id/history` |
| Chuyển tuyến | Xem trước đề xuất dữ liệu tối thiểu, lưu nháp, đặt chờ phê duyệt, hủy. Dữ liệu lưu trong Studio | `GET/POST /cases/:code/referrals`, `PATCH /cases/:code/referrals/:id` |
| Đồng bộ và công tắc | Một provider thông báo, một kho sự kiện, SSE có đường dẫn riêng nằm trong phạm vi cookie khách | `GET /features`, `GET /guest/events`, `GET /events` |

### Migration và RLS

| Migration | Thay đổi |
| --- | --- |
| [008](server/migrations/008-echo-identity.sql) | Kho hash mã khôi phục, tùy chọn chia sẻ và lịch sử đồng ý |
| [009](server/migrations/009-teacher-presence.sql) | Trạng thái, heartbeat và lịch trực theo giáo viên |
| [010](server/migrations/010-support-cards.sql) | Loại thẻ trên tin nhắn hiện có và phản hồi có khóa ngoại đến tin nhắn |
| [011](server/migrations/011-coordination.sql) | Cờ an toàn, lịch sử xử lý và đề xuất điều phối |
| [012](server/migrations/012-support-resources.sql) | Draft, nội dung, danh mục và thời điểm xuất bản tài nguyên theo trường |
| [013](server/migrations/013-protected-storage.sql) | RLS cho nhóm bảng riêng tư hiện có và trường tham chiếu tài nguyên của thông báo |

Các migration dùng RLS mặc định từ chối cho vai trò SQL không phải chủ bảng. Vai trò dịch vụ Fastify hiện là chủ schema và kiểm tra quyền theo hồ sơ tại API. Giữ quy trình migration và kết nối dịch vụ cùng chủ sở hữu trong staging để kiểm chứng giả định này. Không cấp bảng cho người dùng cuối hoặc vai trò báo cáo. Chính sách hiện tại chưa tách chủ bảng/migrator khỏi vai trò runtime thành hai tài khoản SQL có chính sách cấp hàng theo danh tính người dùng.

Mã ECHO-ID gồm 32 byte ngẫu nhiên, lưu SHA-256, giới hạn số yêu cầu và dùng cookie HttpOnly, SameSite=Strict, Secure qua HTTPS. Mã xuất hiện trong body trả về với `Cache-Control: no-store`; ở giao diện, người dùng phải chủ động hiện hoặc sao chép. Khôi phục thay phiên trong transaction và yêu cầu mới trên phiên cũ bị từ chối. Cân nhắc giới hạn đồng thời ở reverse proxy cho hệ thống nhiều tiến trình vì bộ giới hạn của Fastify trong workspace chạy trong bộ nhớ.

Dữ liệu nhận diện chủ động chỉ xuất hiện trong chi tiết hồ sơ sau kiểm tra quyền. Quy tắc safety đọc câu trả lời chính hoặc lời nhắn gốc, ghi tham chiếu và phiên bản quy tắc. Ghi nhận rủi ro diễn ra sau khi lời nhắn đã lưu. Nếu thao tác tạo cờ lỗi, log ghi thông báo kỹ thuật nhưng chưa có hàng đợi bền vững để tự chạy lại. Chuyển tuyến giữ mã hồ sơ, lý do và nơi nhận dự kiến, cùng lịch sử trạng thái nội bộ. Mức quyền đã hạ áp dụng cho các lần xem tiếp theo. Các trường nội dung tự do vẫn do học sinh chủ động nhập.

### Ánh xạ thông báo

| Tình huống | Loại thông báo đang dùng | Người nhận và dữ liệu |
| --- | --- | --- |
| Yêu cầu mới | `NEW_CASE_ASSIGNED` hiện hữu | Giáo viên theo phân công hoặc hàng chờ của trường |
| Lời nhắn khi giáo viên được cấu hình không sẵn sàng | `NEW_OFFLINE_MESSAGE` | Dùng cùng bản ghi thông báo của yêu cầu hoặc hồi âm, không nhân đôi |
| Thẻ công cụ | `SUPPORT_CARD_RECEIVED` | Chủ hồ sơ, tham chiếu thẻ |
| Học sinh chủ động gửi kết quả | `ASSESSMENT_RECEIVED` | Giáo viên phụ trách, tham chiếu thẻ, không kèm điểm |
| Cờ mới cần xem xét hoặc được phân công | `SAFETY_REVIEW_REQUIRED` | Chỉ giáo viên được phân công, tham chiếu cờ, nội dung chung |
| Đổi trạng thái đề xuất | `REFERRAL_STATUS_CHANGED` | Giáo viên thao tác, tham chiếu đề xuất |
| Presence | Làm mới thường xuyên và khi quay lại tab | Trạng thái công khai chung. Chưa có thông báo đẩy cho từng thay đổi |
| Kết thúc phiên | Garden Meetings vẫn dùng trạng thái lịch hẹn có sẵn | Chưa có sự kiện kết thúc Anonymous Live Chat vì không có module nguồn |

ID và thời điểm thông báo dùng bảng hiện có. Kho hiện tại hỗ trợ dedup key, đã đọc và tham chiếu. Badge đếm tin nhắn chưa đọc độc lập với số mục safety và thông báo. Gmail/Web Push hiện có chỉ mang thông tin điều hướng và nội dung chung. Sai khác giữa các event ở trên và worker Gmail gồm email safety riêng, email điều phối riêng và bản tổng hợp đầu ngày, hiện chưa được nối.

### UI và chuyển động

- ECHO-ID dùng giấy nền kem, biểu tượng khóa, xem/ẩn mã và phản hồi sao chép.
- Quyền riêng tư đặt cạnh hành động gửi và trong Hộp thư, có phần xem trước đúng trường sẽ hiển thị.
- Moonlit dùng màu vườn đêm, minh họa có sẵn, liên kết trợ giúp và nút thoát. Bài thở giảm hiệu ứng khi hệ điều hành hoặc ứng dụng yêu cầu giảm chuyển động. Ghi chú tự phản ánh hoạt động trong bộ nhớ trang.
- Âm thanh tổng hợp tại thiết bị, tải module khi mở trang âm thanh. Người dùng chủ động phát, phối ba lớp, chỉnh âm lượng, đổi khung cảnh, hẹn giờ và thoát chế độ toàn màn hình.
- Studio thêm mục điều phối, quản lý tài nguyên và thống kê theo các lối vào gọn. Các biểu mẫu review và chuyển tuyến yêu cầu thao tác xác nhận.

Thông tin hỗ trợ công khai dùng [nguồn Chính phủ về tổng đài khẩn cấp 112](https://xaydungchinhsach.chinhphu.vn/nhung-dieu-can-biet-ve-tong-dai-112-so-dien-thoai-tiep-nhan-thong-tin-va-noi-dung-thong-tin-ve-su-co-tham-hoa-119250714134442873.htm). Nhà trường có thể dùng nội dung CMS của trang hỗ trợ để thêm kênh riêng đã xác minh.

### Tệp đã thay đổi

- Backend `server/app.mjs`, `cases.mjs`, `guest.mjs`, `mail.mjs`, `worker.mjs`, `index.mjs`, `notifications.mjs`. Module mới `echo-features.mjs`, `echo-identity.mjs`, `teacher-presence.mjs`, `support-toolkit.mjs`, `coordination.mjs`, `support-resources.mjs`.
- Frontend `src/app/{router.tsx,demoStore.tsx,echoFeatures.ts,useConsultation.ts}`, `src/components/Layout.tsx`, `src/data/demo.ts`, `src/pages/{InboxPages.tsx,InfoPages.tsx,JarsPages.tsx,teacher/StudioPages.tsx,teacher/CasePages.tsx}`, `src/features/{Conversation.tsx,letters/LetterReading.tsx,home/sections.tsx,appointments/useMeetingUpdates.ts}`.
- Thư mục frontend mới `src/features/{echo-identity,privacy,teacher-presence,case-brief,moonlit-support,support-toolkit,reflection-lab,safety-center,referrals}`.
- Cấu hình và nghiệm thu `.env.example`, `package.json`, `server/echo360.test.mjs`, sáu migration ở trên, `README.md`, `FEATURE_INVENTORY.md` và báo cáo này.

## Triển khai staging

1. Tạo cơ sở dữ liệu PostgreSQL và bản sao cấu hình dành riêng cho dữ liệu hư cấu. Đặt `DATABASE_URL`, `APP_ORIGIN` HTTPS, `GUEST_SCHOOL` và `RUN_WORKER` theo topology của staging. Sao lưu cơ sở dữ liệu trước khi áp dụng migration.
2. Dùng Node.js 22.18 trở lên. Chạy `npm ci`, `npm run test:api` và `npm run build:consultation`. Phục vụ `dist-consultation` với SPA fallback. Chuyển `/api/v1/*` đến Fastify cùng origin và giữ kết nối SSE không đệm nếu proxy hỗ trợ.
3. Khởi động API để áp dụng migration theo phiên bản. Chọn tài khoản giáo viên hợp lệ trong `GUEST_SCHOOL` bằng `TEACHER_PRESENCE_EMAIL`. Bật từng cờ trong [.env.example](.env.example) trên staging. `MOONLIT_EXERCISES_APPROVED`, `ASSESSMENT_CONTENT_APPROVED`, `SAFETY_WORKFLOW_APPROVED` và `REFERRAL_WORKFLOW_APPROVED` cần quyết định của đơn vị phụ trách.
4. Cấu hình `SAFETY_RULES_JSON` theo schema trong [coordination.mjs](server/coordination.mjs). Cung cấp phiên bản, danh mục, cụm từ và cụm loại trừ đã được duyệt. `AUTHORIZED_REFERRAL_RECIPIENTS_JSON` nhận các mục `id`, `label` và `school` sau khi đơn vị xác minh. Không đưa thông tin học sinh vào hai biến cấu hình.
5. Xác nhận các hồ sơ hư cấu trên hai trình duyệt độc lập, chuyển tài khoản, ẩn/hiện dữ liệu, chụp metadata thông báo, chạy thử quy trình backup/restore và mời giáo viên nghiệm thu. Gmail Reply chỉ bật với quy trình đã được duyệt và hộp Gmail chuyên dụng có nhãn, OAuth và secret đúng cấu hình.

### Các phần còn thiếu hoặc cần xác nhận

- Tích hợp workspace Anonymous Live Chat, trạng thái nhận phiên/công suất, công cụ gửi trong phiên chat, kết thúc phiên và phản hồi thời gian thực trên kênh chat đó.
- Chuẩn hóa vùng cảm xúc thành trường có cấu trúc khi được đồng ý thêm bước chọn vào biểu mẫu. Việc liên kết yêu cầu với ca và Garden Meetings vẫn dùng quy trình hiện tại.
- Quản lý mẫu thẻ tùy chỉnh và ghim dùng chung, thống kê toàn bộ phiên, thời gian phản hồi và xuất dữ liệu nghiên cứu khi có chính sách cho phép. Thống kê hiện tại tổng hợp theo hồ sơ phụ trách, gồm phân bố mức nhẹ nhõm khi mỗi nhóm hiển thị đủ mẫu.
- Hàng đợi bền vững cho lỗi xử lý safety, phê duyệt danh sách quy tắc và kiểm tra giảm cảnh báo sai trên tập dữ liệu đã được đơn vị cho phép. Quản trị đề xuất chuyển tuyến kết thúc ở trạng thái nội bộ; chưa triển khai tiếp nhận, phê duyệt bởi bên thứ hai hoặc trao đổi dữ liệu.
- Thử nghiệm PostgreSQL thật với vai trò runtime và proxy production, nhiều tiến trình SSE, Gmail thật, Web Push trên Windows, máy đọc màn hình và nghiệm thu giáo viên.
- Chưa có script lint trong package. Chưa chạy công cụ lint trên dự án.

## Kết quả kiểm tra local

### TypeScript

`npm run typecheck` hoàn tất thành công.

### Lint và cú pháp

Dự án chưa có cấu hình lint. `node --check` hoàn tất với toàn bộ mô-đun JavaScript trong `server/`.

### Kiểm thử nghiệp vụ và tích hợp

`npm run test:api` chạy 12 bài kiểm thử trên PGlite. Các luồng cũ gồm Lọ cảm xúc, Botanical Letters, đăng nhập, thông báo, Gmail giả lập và Garden Meetings nằm trong bộ này.

### Kiểm thử bảo mật

Bộ API bao gồm phiên khách hết hiệu lực sau khôi phục, hai yêu cầu đồng thời với cùng khóa, khóa đã đổi, rate limit, quyền theo chủ hồ sơ và giáo viên phụ trách, RLS với vai trò SQL không tin cậy, thông báo chống trùng và cách ly dữ liệu trên SSE.

### Trình duyệt

Chrome headless ở chiều rộng 390 px và API PGlite trong bộ nhớ đã kiểm tra gửi hồ sơ sau khi xem trước quyền chia sẻ, mã khôi phục mặc định ẩn, khôi phục sau khi xóa cookie, bài thở giảm chuyển động và tạm dừng, grounding bỏ qua và kết thúc, phát âm thanh chủ động và tắt toàn bộ.

### Production build

`npm run build` và `npm run build:consultation` đều tạo được bản đóng gói. Chưa đưa các bản build này lên môi trường triển khai.

### Checklist trước khi dùng dữ liệu thật

- [ ] Xác nhận workspace chứa Anonymous Live Chat và hợp đồng tích hợp nếu kênh này nằm trong đợt phát hành.
- [ ] Nghiệm thu PostgreSQL, RLS, proxy HTTPS, cách ly môi trường, quản lý secret, backup và restore.
- [ ] Phê duyệt thông báo quyền riêng tư, chính sách giữ dữ liệu, câu hỏi, bài tập và quyền nghiên cứu.
- [ ] Phê duyệt người trực, kênh hỗ trợ đã xác minh, bộ quy tắc safety và quy trình chuyển tuyến.
- [ ] Kiểm tra Gmail, VAPID, thông báo hệ điều hành và khả năng tiếp cận trên thiết bị thực.
- [ ] Kiểm thử với dữ liệu hư cấu, duyệt kết quả và nhận phê duyệt triển khai trước khi mở cho học sinh.
