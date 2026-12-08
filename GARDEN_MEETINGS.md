# Garden Meetings

Garden Meetings dùng các bảng lịch hẹn và tài khoản hiện có của ECHORICAL. Đặt lịch, đổi lịch và phản hồi không tạo hồ sơ tâm sự hoặc tin nhắn Botanical Letters. Dữ liệu lịch của khách thuộc phiên ẩn danh trên trình duyệt đã tạo lịch.

## Đường dẫn

- Học sinh: `/appointments`, `/appointments/book`, `/appointments/me`, `/appointments/:id`, `/appointments/:id/reschedule`.
- Giáo viên: `/teacher/appointments`, `/teacher/appointments/calendar`, `/teacher/appointments/requests`, `/teacher/appointments/availability`, `/teacher/appointments/:id`, `/teacher/appointments/analytics`. `/teacher/appointments/settings` dẫn tới phần cấu hình.
- `/appointment` tiếp tục mở khu đặt lịch từ các liên kết cũ trên website kết nối API.

## Cấu hình dành cho giáo viên

1. Đăng nhập Studio. Vào **Lịch trao đổi → Cấu hình lịch**.
2. Chọn hình thức, thời lượng, khoảng nghỉ, thời hạn mở lịch, thời gian báo trước và số hẹn mỗi ngày. Điền địa điểm đã được trường xác nhận nếu cần.
3. Thêm một hoặc nhiều khoảng giờ mỗi ngày. Dùng **Ngày nghỉ và giờ đặc biệt** để chặn, mở thêm hoặc thay lịch định kỳ trong ngày. Chặn cả ngày bằng khoảng từ 00:00 đến 00:00 ngày kế tiếp.
4. Bật nhận lịch, chọn **Xem trước**, rồi **Lưu cấu hình**. Kiểm tra các cuộc hẹn đã có nếu hệ thống báo xung đột. Hệ thống giữ các cuộc hẹn đã lưu.
5. Xử lý yêu cầu từ **Yêu cầu mới**. Đề xuất giờ khác giữ lịch cũ cho tới khi bên kia đồng ý và hệ thống kiểm tra lại khung giờ mới. Chỉ đánh dấu hoàn thành sau khi cuộc trao đổi diễn ra.

## Mã nguồn, dữ liệu và quyền

- Frontend: `src/features/appointments/GardenMeetings.tsx`, `MeetingsStudio.tsx`, `useMeetingUpdates.ts`, `meetings.css`. Lịch Studio, lịch Mini App và điều khiển tháng dùng lại các component hiện có.
- Backend: `server/appointment-availability.mjs` sinh lịch định kỳ và kiểm tra khả dụng. `server/garden-meetings.mjs` xử lý cấu hình, hồ sơ lịch, đề xuất đổi giờ, lịch sử và thống kê. `server/operations.mjs` giữ các endpoint cũ cho đặt, xác nhận và hủy. `server/appointment-mail.mjs` và worker gửi nhắc.
- Migration `007-garden-meetings.sql` bổ sung mã cuộc hẹn, cấu hình giáo viên, đề xuất đổi lịch, lịch sử, phiên bản nhắc và hàng đợi email yêu cầu. Migration giữ nguyên ID và dữ liệu hiện có. Không có dependency mới.
- API Fastify kiểm tra khách sở hữu cuộc hẹn hoặc giáo viên được gán. Mã APT chỉ dùng để hiển thị. RLS bật ở các bảng lịch và khóa mặc định vai trò SQL không sở hữu bảng. API hiện dùng kết nối máy chủ và thực thi điều kiện theo người dùng ở tầng dịch vụ. Không cấu hình truy cập cơ sở dữ liệu trực tiếp từ trình duyệt.
- Ghép hộp thư Mini App và web tiếp tục chỉ áp dụng cho hộp thư. Lịch vẫn tách theo phiên tạo. Phiên bản web chứa giao diện Garden Meetings đầy đủ hơn giao diện đặt lịch hiện có của Mini App.

## Staging và điều kiện vận hành

- Dùng PostgreSQL staging riêng, tên miền HTTPS và cấu hình đúng `APP_ORIGIN`, `DATABASE_URL`, `GUEST_SCHOOL`. Sao lưu và thử khôi phục trước khi áp dụng migration cho cơ sở dữ liệu có dữ liệu thật.
- Tạo tài khoản giáo viên đúng đơn vị, điền Gmail công vụ nếu trường bật gửi mail, xác minh tên hiển thị, địa điểm và đường dẫn hỗ trợ trước khi mở lịch. Không đưa lịch thử vào hệ thống của trường.
- Chạy API và worker. Nếu tách worker, dùng PostgreSQL chung và đặt `RUN_WORKER=0` trên tiến trình API. Chọn `APPOINTMENTS_ENABLED=0` để tạm ngừng nhận lịch mới trong khi vẫn cho phép xem và quản lý lịch cũ.
- Bật `APPOINTMENT_MAIL_ENABLED=1` sau khi cấu hình Gmail và kiểm thử với hộp thư staging. Email thông báo yêu cầu không kèm ghi chú. Email nhắc cô tư vấn dùng mốc 24 giờ. Thông báo trong ứng dụng dùng các mốc 24 giờ, 1 giờ và 10 phút do giáo viên cấu hình. Web Push dùng VAPID, quyền của thiết bị và tùy chọn thông báo hiện có.
- Kiểm tra proxy giữ kết nối SSE. Giao diện vẫn kiểm tra định kỳ khi SSE không khả dụng. Các sự kiện SSE đang truyền trong cùng tiến trình API, nên cần kiểm tra cập nhật qua nhiều tiến trình khi chạy staging.
- Xác nhận quyền truy cập giữa học sinh, giáo viên và đơn vị. Kiểm tra lịch, gửi nhắc và hủy trên dữ liệu hư cấu. Kiểm tra Gmail thật, Web Push Windows và thiết bị Zalo sau khi có cấu hình xác minh.
- Nhà trường cần phê duyệt thời hạn lưu dữ liệu, quy trình sao lưu, khôi phục, xóa và chính sách hỗ trợ trước khi vận hành. Lời mời chủ động của giáo viên, danh sách chờ và đồng bộ lịch ngoài hai chiều nằm ngoài phiên bản này.
