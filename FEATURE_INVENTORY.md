# ECHORICAL — Feature Inventory & Architecture Map

| Feature | Route | Primary Components | Current Data Source | Backend Endpoint(s) | Access Role | Data Sensitivity | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Trang chủ & Giới thiệu | `/` | `HomePage`, `HeroSection`, `NeedGuide` | Static + `/api/v1/content` | `GET /api/v1/content` | Public (Guest) | Public | Production-ready |
| Lọ cảm xúc (1–5) | `/jars`, `/jars/:slug` | `JarsPage`, `JarDetailPage`, `JarForm` | `src/data/jars.ts` + API | `POST /api/v1/guest/cases`, `POST /api/v1/cases` | Guest / Student | High (Mental health) | Production-ready |
| Botanical Letters (Hộp thư) | `/inbox`, `/inbox/:id` | `InboxPage`, `ConversationPage`, `LetterReading`, `ReplyComposer` | API (`guest` / `student`) | `GET /api/v1/guest/cases`, `GET /api/v1/guest/cases/:id`, `POST /api/v1/guest/cases/:id/messages`, `POST /api/v1/guest/cases/:id/read` | Student Owner (Cookie/Session) | High (Private) | Production-ready |
| Khu vườn cá nhân | `/garden` | `GardenPage` | API (`/guest/personal`) | `GET/POST /api/v1/guest/personal` | Guest Owner | Low | Production-ready |
| Nhật ký & Check-in cảm xúc | `/journal` | `JournalPage`, `MoodCheckIn` | API (`/guest/personal`) | `GET/POST /api/v1/guest/personal` | Guest Owner (Private) | High (Private) | Production-ready |
| Góc bưu thiếp dịu dàng | `/#postcards`, `/jars/buu-thiep-diu-dang` | `PostcardViewer` | `src/data/jars.ts` + CMS | `GET /api/v1/content`, `POST /api/v1/guest/personal` | Public / Guest | Public | Production-ready |
| Đặt lịch tư vấn (Học sinh) | `/appointment` | `AppointmentPage`, `LiveAppointments` | API (`/guest/slots`, `/guest/appointments`) | `GET /api/v1/guest/slots`, `GET/POST /api/v1/guest/appointments`, `PATCH /api/v1/guest/appointments/:id` | Guest Owner | Medium | Production-ready |
| Thư viện cảm xúc | `/library`, `/library/:slug` | `LibraryPage`, `ArticlePage` | `src/data/articles.ts` + CMS | `GET /api/v1/content` | Public | Public | Production-ready |
| Thông tin và điều hướng hỗ trợ | `/support`, `/about`, `/privacy` | `SupportPage`, `SupportFinder`, `AboutPage`, `PrivacyPage` | Static + CMS | `GET /api/v1/content` | Public | Public | Production-ready |
| Đăng nhập Giáo viên | `/teacher/login` | `TeacherLoginPage`, `Access`, `SignInForm` | API (`/session`) | `GET/POST/DELETE /api/v1/session` | Public → Teacher | Auth | Production-ready |
| Studio Tổng quan & Thống kê | `/teacher`, `/teacher/analytics` | `TeacherDashboardPage`, `TeacherAnalyticsPage` | API (`/cases`, `/studio/appointments`, `/teacher/analytics`) | `GET /api/v1/cases`, `GET /api/v1/studio/appointments`, `GET /api/v1/teacher/analytics` | Teacher | Aggregated / Assigned | Production-ready |
| Quản lý & Chi tiết Hồ sơ | `/teacher/cases`, `/teacher/cases/:id`, `/teacher/messages` | `TeacherCasesPage`, `TeacherCaseDetailPage`, `Conversation`, `CaseControls` | API (`/cases`, `/cases/:id`, `/teacher/templates`) | `GET /api/v1/cases/:id`, `PATCH /api/v1/cases/:id`, `POST /api/v1/cases/:id/messages`, `GET/POST /api/v1/teacher/templates` | Assigned / School Teacher | High (Strict RBAC) | Production-ready |
| Lịch tư vấn Studio | `/teacher/appointments` | `TeacherAppointmentsPage`, `LiveAppointments` | API (`/studio/appointments`) | `GET /api/v1/studio/appointments`, `PATCH /api/v1/studio/appointments/:id` | Teacher | Medium | Production-ready |
| Trung tâm thông báo | Header / Studio Topbar | `NotificationCenter` | API (`/notifications`, `/guest/notifications`, `/events`) | `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all`, `GET /api/v1/events` | Student / Teacher | Metadata only | Production-ready |
| Quản trị & Biên tập (Admin/CMS) | `/admin` | `AdminPage` | API (`/admin/*`) | `/api/v1/admin/overview`, `/staff`, `/duty`, `/queue-routes`, `/case-assignments`, `/slots`, `/content`, `/moderation`, `/mail` | Admin / Editor | Restricted (No case body) | Production-ready |

## Đối chiếu phạm vi ECHO 360

| Tính năng | Trạng thái trong workspace | Thành phần tái sử dụng hoặc giới hạn |
| --- | --- | --- |
| Healing Garden & chuyển động | Có mã nguồn và build riêng cho web | Token CSS, Lora, Be Vietnam Pro, Motion Provider và chế độ giảm chuyển động |
| Lọ cảm xúc & Student Portal | Có biểu mẫu, phiên khách, thư và các trang cá nhân | `accounts`, `sessions`, `cases`, định tuyến trong `router.tsx` |
| Botanical Letters | Có thư hai chiều, mốc đã đọc, lịch sử và kiểm soát truy cập | Dùng lại `messages`, `LetterReading`, `Conversation` cho thẻ hỗ trợ |
| Anonymous Live Chat | Thiếu mã nguồn riêng trong workspace | Không tìm thấy route, API hay schema cho phiên chat trực tiếp. SSE hiện tại đồng bộ thư và lịch |
| Garden Meetings | Có mô-đun, bảng, kiểm thử nghiệp vụ riêng | Lịch hẹn hoạt động độc lập với giờ trực |
| Studio và xác thực | Có cổng giáo viên, phân công, luồng tiếp nhận và xác thực cookie | API kiểm tra vai trò, trường, chủ sở hữu và người được phân công |
| SSE, tab, favicon, Web Push | Có Notification Provider, badge, VAPID và service worker | SSE khách dùng đường dẫn riêng. Trình duyệt giữ cách tính badge hiện có |
| Gmail | Có OAuth, hàng đợi, nhắc hẹn và nhập hồi âm thread đã xác minh | Hồi âm có công tắc riêng. Gmail thực tế cần xác nhận trong staging |
| RLS | Migration 007 chỉ bật RLS cho các bảng lịch trước khi mở rộng | 008–013 thêm bảo vệ cho kho mới và nhóm bảng riêng tư. Xem phạm vi vai trò trong báo cáo |
| ECHO-ID và quyền chia sẻ | Đã triển khai, bật riêng qua API | Tái sử dụng phiên khách và hồ sơ. Migration 008 |
| Presence & Case Brief | Đã triển khai cho hồ sơ và web | Presence dùng heartbeat và giờ trực riêng. Case Brief đọc metadata, thiếu trường cảm xúc nếu biểu mẫu chưa thu thập. Migration 009 |
| Moonlit & tài nguyên | Đã triển khai, nội dung nâng cao cần duyệt | Hoạt động theo lựa chọn, âm thanh tổng hợp và xuất bản tài nguyên. Migration 012 |
| Toolkit, thang đo, Reflection Lab | Đã triển khai trên Hộp thư và Studio | Thẻ và phản hồi theo hồ sơ, thiếu tích hợp với chat trực tiếp riêng. Migration 010 |
| Safety Center | Có quy tắc cấu hình, hàng chờ và lịch sử | Cần quy tắc và phê duyệt của đơn vị. Migration 011 |
| Điều phối chuyển tuyến | Có bản đề xuất, chờ duyệt và hủy | Cần danh sách nơi nhận và quy trình phê duyệt. Chưa có cổng tiếp nhận. Migration 011 |
| Hồ sơ đồng hành | Bật theo lựa chọn của học sinh, mã ECHO ổn định theo chủ phiên và chọn từng hồ sơ cũ | `/inbox/journey`, `/teacher/journeys`, tham chiếu hồ sơ, lịch sử, lời nhắn và phản hồi có quyền. Migration 014 |
| Smart Queue và Sentinel | Gộp theo hồ sơ, ưu tiên P0–P3, điều chỉnh thủ công, mốc theo dõi và xét cảnh báo | `/teacher/support-queue`, tận dụng Safety Center và dữ liệu tin nhắn hiện có. Migration 014 |
| Hỗ trợ gấp | Có gửi ngay hoặc kèm lời nhắn, xác nhận tách biệt và nhắc có giới hạn | `/urgent-support`, Hộp thư và trang hỗ trợ. Phải cấu hình người phụ trách và quy trình. Migration 014 |
| Thông báo nền | Worker gửi các sự kiện mới qua VAPID, có Gmail dự phòng cho yêu cầu gấp và nhắc chưa đọc theo lựa chọn | Tái sử dụng `notifications`, `push_subscriptions`, `mail_outbox` và service worker. Migration 014 |

Các nhãn trạng thái ở bảng cũ mô tả mức triển khai trong mã nguồn. [Báo cáo ECHO 360](ECHO_360_REPORT.md) ghi riêng phạm vi đã kiểm thử và điều kiện để mở cho dữ liệu thật.
