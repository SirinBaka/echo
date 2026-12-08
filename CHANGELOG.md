# Nhật ký thay đổi ECHORICAL

## 07/12/2026

### Fluid Motion System 3.0

- Chuẩn hóa token chuyển động, phản hồi khi nhấn, trạng thái gửi, tiêu điểm biểu mẫu, tab và lớp phủ. Bổ sung ba mức Fluid, Gentle và Minimal.
- Giữ hiệu ứng minh họa Lọ cảm xúc, phong bì và khu vườn. Giới hạn hiệu ứng nền ngoài màn hình, trên mobile và khi thiết bị yêu cầu giảm chuyển động.
- Tối ưu nhịp chuyển cảnh trong Studio và giữ thứ tự hàng đợi khi giáo viên đang thao tác bằng bàn phím hoặc trong biểu mẫu. [Báo cáo Motion Audit và benchmark](FLUID_MOTION_REPORT.md)

## 06/12/2026

### Tài liệu

- Bổ sung sổ tay Word 17 trang về các tính năng web, công dụng, cách sử dụng và quyền truy cập theo vai trò. [Sổ tay tính năng và vận hành](echo-tinhnangv1.docx)
- Mở rộng phần Gmail công vụ ở trang 13–15. Tài liệu mô tả từng loại email, người nhận, lịch nhắc hồ sơ 24–48–72 giờ, email lịch hẹn, Gmail dự phòng cho yêu cầu gấp, Gmail Reply, cấu hình OAuth và cách xử lý lỗi.

### Tính năng bổ sung

- **Hồ sơ đồng hành.** Học sinh chọn liên kết các hồ sơ với một mã ẩn danh và có thể dừng chia sẻ. Giáo viên xem được lịch sử của các hồ sơ đã liên kết trong phạm vi được giao.
- **Điều phối hỗ trợ.** Smart Queue xếp hồ sơ theo mức P0–P3. Giáo viên có thể lọc, tiếp nhận, đặt mốc theo dõi và xem cảnh báo cần xử lý trong Safety Center.
- **Yêu cầu hỗ trợ gấp.** Học sinh gửi yêu cầu từ web và theo dõi thời điểm giáo viên xác nhận. Nhắc tiếp nhận có giới hạn và dừng lập lịch khi giáo viên xác nhận.
- **Thông báo nền.** Mở rộng Web Push cho các sự kiện hỗ trợ và thêm lựa chọn nhắc thư chưa đọc. Gmail công vụ có thể làm kênh dự phòng cho yêu cầu gấp khi được cấu hình.

### Tích hợp đã gỡ

- Gỡ Zalo Mini App khỏi giao diện, nút ghép hộp thư, API, cấu hình và quy trình build. Hồ sơ đã lưu vẫn được giữ trong cơ sở dữ liệu.
- Gỡ tích hợp AI và tính năng sinh bản nháp. Studio vẫn có mẫu phản hồi nhanh để giáo viên tự chọn và chỉnh sửa.

### Cải tiến giao diện mobile

- Hồ sơ đồng hành hiển thị trạng thái chia sẻ và liên kết của từng hồ sơ. Có trạng thái tải, nút thử lại và xác nhận sau khi lưu.
- Hỗ trợ gấp đặt hướng dẫn trợ giúp ngay phía trên biểu mẫu, hiển thị rõ lịch sử yêu cầu và xác nhận trước khi hủy.
- Studio tách ô tìm kiếm khỏi hàng nút công cụ trên màn hình hẹp. Hàng đợi xuống hàng theo chiều rộng, hiển thị nhãn ưu tiên và có nút xóa bộ lọc.

### Kiểm chứng

- **TypeScript:** đạt.
- **Kiểm thử API:** 14/14 bài đạt, gồm phân quyền hồ sơ, lịch hẹn, hàng đợi, hỗ trợ gấp và Gmail giả lập.
- **Build:** Web và Consultation đều thành công.
- **Chrome:** kiểm tra ở 320, 375 và 390 px. Đã thử bật Hồ sơ đồng hành, tìm và lọc hồ sơ trong Studio, gửi yêu cầu gấp, xác nhận tiếp nhận từ Studio và hủy yêu cầu.
- **Kiểm thử mở rộng:** 54 lượt mở trang trên Chrome mobile, đã kiểm tra bảy thẻ quản trị và giới hạn quyền biên tập. Các luồng thao tác gồm gửi bốn biểu mẫu Lọ cảm xúc, lưu nhật ký và bưu thiếp, gieo và tưới cây, nhận hồi âm trong Hộp thư, đặt lịch và đổi lịch qua hai vai trò.
- **Vận hành:** Gmail công vụ và Web Push trên thiết bị thật cần được nghiệm thu tại đơn vị. [Báo cáo kỹ thuật](ECHO_360_REPORT.md) · [Hướng dẫn cấu hình](README.md)

### Cấu hình tài khoản Studio

- Các lệnh tạo tài khoản và chạy máy chủ đọc được cả `.env` và `.env.local`. Đã kiểm thử tạo tài khoản giáo viên, đăng nhập và giữ nguyên mật khẩu cũ khi chạy lại với email trùng. [Hướng dẫn tạo tài khoản](README.md#tạo-tài-khoản-giáo-viên-từ-env)

## 05/12/2026

- **Kết nối dữ liệu và phân quyền.** Thêm API tư vấn, phiên khách và đăng nhập Studio. Hồ sơ, hồi âm hai chiều và mốc đã đọc được lưu trên máy chủ. Giáo viên truy cập theo đơn vị và phân công.
- **Điều phối và Gmail công vụ.** Thêm phân luồng hồ sơ, giáo viên trực, email báo hồ sơ hoặc lời nhắn mới, nhắc hồ sơ chờ ở mốc 24, 48 và 72 giờ và hồi âm qua Gmail có xác minh. [Hướng dẫn Gmail](README.md#gmail-công-vụ)
- **Quản trị và xuất bản.** Bổ sung quản lý nhân sự, phân công hồ sơ, điều phối lịch, CMS có bản nháp và phiên bản, kiểm duyệt bài Ánh sáng nhỏ. [Migration vận hành](server/migrations/002-operations.sql) · [Migration phân luồng](server/migrations/003-queue-routing.sql)
- **Connected Garden và thông báo.** Kết nối nhật ký, check-in, cây và bưu thiếp với phiên khách. Bổ sung ghim hồ sơ, mẫu phản hồi, trung tâm thông báo, số chưa đọc trên tab và favicon, Web Push và giờ yên lặng. [Migration thông báo](server/migrations/005-notifications.sql) · [Migration Connected Garden](server/migrations/006-connected-garden.sql)
- **Garden Meetings.** Bổ sung khung giờ do giáo viên cấu hình, yêu cầu đặt lịch, xác nhận, hủy, đề xuất đổi giờ hai chiều và lịch sử cuộc hẹn. Thêm hàng đợi email nhắc lịch theo cấu hình. [Hướng dẫn Garden Meetings](GARDEN_MEETINGS.md) · [Migration nhắc lịch](server/migrations/004-appointment-reminders.sql) · [Migration Garden Meetings](server/migrations/007-garden-meetings.sql)

## 04/12/2026

- **Nền giao diện web.** Bản mã nguồn có trang chủ, giới thiệu, quyền riêng tư, thư viện cảm xúc và giao diện Healing Garden/Moonlit.
- **Năm Lọ cảm xúc.** Có các lối gửi tâm sự, góp ý, chia sẻ điều tích cực, tìm người đồng hành và mở bưu thiếp.
- **Botanical Letters và Studio bản đầu.** Có danh sách phong bì, trang đọc thư và soạn hồi âm. Studio có màn hình tổng quan và quản lý hồ sơ trong chế độ minh họa.
- **Không gian cá nhân và chuyển động.** Có check-in, nhật ký và bưu thiếp, cùng hạ tầng chuyển động, chế độ giảm chuyển động và điều hướng nội bộ.

Các mốc 04–05/12 được khôi phục từ dấu thời gian tệp nguồn, migration và tài liệu trong workspace theo giờ Việt Nam. Chúng ghi nhận các tính năng đã có ở từng giai đoạn của dự án.
