# ECHORICAL – Fluid Motion System 3.0

Ngày kiểm tra theo giờ Việt Nam: **07/12/2026**.

## Motion audit

| Khu vực | Hiện trạng trước nâng cấp | Thay đổi |
| --- | --- | --- |
| Trang chủ và minh họa | Scroll reveal chạy lại khi vùng xuất hiện lần nữa. Hiệu ứng mở ảnh nội suy `clip-path` trên bề mặt lớn. | Reveal một lần với IntersectionObserver, dùng fade CSS trên mobile. Khung ảnh dùng opacity và dịch chuyển nhẹ. Cây dừng ngoài viewport và khi tab ẩn. Mobile và Gentle chỉ giữ một lớp thân cây chuyển động. |
| CTA và con trỏ | Magnetic CTA đọc vị trí và ghi CSS ở mỗi sự kiện con trỏ. | Gộp vị trí con trỏ mới nhất vào một requestAnimationFrame. Hủy khung chờ khi rời, tab ẩn, đổi chế độ hoặc component unmount. CTA chính giữ hitbox ổn định. |
| Công cụ tương tác | Nút, biểu mẫu, tooltip, tab và select dùng nhiều nhịp riêng. | Token dùng chung cho nhấn/thả, focus, icon và phản hồi khi gửi. Tab thông báo có chỉ báo dịch chuyển và điều khiển bằng phím. Giữ hành vi select, checkbox và radio gốc của trình duyệt. |
| Điều hướng | Một số liên kết dùng snapshot toàn trang và trùng với animation khi route vào. | Artwork Lọ cảm xúc có shared transition trên desktop hỗ trợ API. Các route riêng tư dùng animation vào trang hoặc hiệu ứng phong bì sẵn có. Studio dùng fade ngắn. |
| Dialog và thông báo | Chỉ có chuyển động mở dialog. Scroll lock phụ thuộc việc phục hồi style từ JavaScript. | Native dialog giữ focus trap và Escape. Đóng bằng nút đóng, Escape hoặc backdrop có fade ngắn, khóa cuộn bằng trạng thái dialog đang mở và hoàn trả focus. Drawer mobile mở từ dưới. Popover có enter/exit trên trình duyệt hỗ trợ discrete transition. |
| Studio, lịch và tải dữ liệu | Bảng có thể hiện trạng thái rỗng trong lúc đang tải. Hàng đợi có thể đổi thứ tự ngay khi giáo viên đang sửa. Lịch đổi chiều cao theo số hàng của tháng. | Placeholder có nhãn tải, lịch giữ sáu hàng, hàng đợi giữ vị trí khi focus ở trong danh sách. Nhãn ưu tiên và cập nhật dữ liệu vẫn hiển thị ngay. |

## Kiến trúc và thành phần

- **Nền chuyển động.** `MotionProvider` đọc lựa chọn Fluid, Gentle hoặc Minimal, áp dụng `prefers-reduced-motion` của hệ điều hành và cài đặt khởi tạo trước khi React chạy. Tùy chọn chỉ lưu tại trình duyệt. Fluid trên desktop bật hiệu ứng nền đầy đủ. Gentle và mobile giảm số lớp. Minimal tắt hiệu ứng nền, magnetic và cuộn mượt.
- **Primitive dùng chung.** `motion.css` áp dụng phản hồi cho button, link, card tương tác, control, hàng bảng, lịch và dropdown hiện có. `Dialog`, `MotionSubmitIcon`, `MotionPlaceholder`, `MotionIndicator` và `MotionSettings` dùng lại các component hiện tại. Chỉ báo nội suy transform qua Web Animations API, CSS springs được tạo từ thư viện Motion đang dùng.
- **Các luồng được áp dụng.** Điều hướng công khai, Lọ cảm xúc, Botanical Letters, Composer Studio, thông báo và tùy chọn thông báo, Garden Meetings, Hồ sơ đồng hành, hỗ trợ gấp, Smart Queue và bảng hồ sơ Studio. Luồng gửi dùng trạng thái request hiện có. Dấu xác nhận chỉ hiện khi gửi thành công.

### Token

| Nhóm | Giá trị |
| --- | --- |
| Thời lượng | instant 80 ms, press 100 ms, fast 150 ms, normal 220 ms, medium 300 ms, slow 400 ms, reveal 500 ms, cinematic 750 ms, ambient 12 giây |
| Easing | Smooth Out `(.22,1,.36,1)`, Smooth In-Out `(.65,0,.35,1)`, Standard `(.4,0,.2,1)`, Decelerate `(0,0,.2,1)`, Accelerate `(.4,0,1,1)` |
| Spring | Soft 260/24/0,8, Snappy 400/30/0,7, Gentle 180/25/1 theo thứ tự stiffness, damping, mass |

### Tệp nguồn

| Phần | Tệp |
| --- | --- |
| Bootstrap và nền | `index.html`, `src/main.tsx`, `src/motion/{tokens,preference}.ts`, `src/motion/MotionProvider.tsx`, `src/styles/{motion,living-motion}.css` |
| Điều hướng và primitive | `src/app/theme.tsx`, `src/components/{Layout,ui,MotionIndicator,MotionSettings,MotionElements,RouteMotionLink,MagneticButton,Calendar}.tsx` |
| Vòng đời hiệu ứng | `src/hooks/{usePointerOffset,useScrollEffects,useAmbientScene}.ts`, `src/features/home/sections.tsx` |
| Luồng nghiệp vụ dùng primitive mới | `src/pages/JarsPages.tsx`, `src/pages/teacher/{CasePages,StudioPages}.tsx`, `src/features/Conversation.tsx`, `src/features/letters/{LetterReading,ReplyComposer}.tsx`, `src/features/consultation/NotificationCenter.tsx`, `src/features/notifications/NotificationProvider.tsx`, `src/features/appointments/GardenMeetings.tsx`, `src/features/support-operations/{SmartQueue,UrgentSupport}.tsx`, `src/features/support-operations/support-operations.css` |

Dependency giữ nguyên. Build dùng Motion, React, React Router và Vite đã có.

## Benchmark

Đo trên Chrome headless 158, bản build Consultation, API cục bộ và PGlite thử nghiệm. Mỗi mẫu dài 1,5 giây sau khi màn hình mở. Desktop 1280 × 850 cuộn trang chủ từ đầu xuống tối đa 2.400 px. Studio đóng/mở sidebar theo kịch bản. Mobile mô phỏng 390 × 850, CPU throttling 4×, cuộn cùng kịch bản trang chủ.

| Mẫu | P95 khoảng cách rAF trước → sau | Mẫu trên 25 ms / tổng mẫu | Long tasks trên 50 ms | LayoutCount | Main-thread task duration |
| --- | ---: | ---: | ---: | ---: | ---: |
| Trang chủ desktop | 33,4 → 33,2 ms | 23/64 → 5/84 | 1 → 0 | 63 → 77 | 988,1 → 866,4 ms |
| Sidebar Studio | 16,7 → 16,7 ms | 0/91 → 0/91 | 0 → 0 | 7 → 13 | 79,6 → 84,7 ms |
| Trang chủ mobile CPU 4× | 83,3 → 33,4 ms | 23/47 → 25/64 | 5 → 2 | 50 → 63 | 1.534,9 → 1.670,9 ms |

Script dùng `requestAnimationFrame`, PerformanceObserver và chỉ số Chrome DevTools Protocol. Số lần cuộn theo chương trình phụ thuộc số callback trong 1,5 giây. LayoutCount và thời gian main thread tăng trong mẫu mobile cuối, dù có ít long task hơn. Hai bản trung gian từng ghi P95 mobile 50,0 ms và 83,3 ms. Các lần ghi nhận trên 25 ms là khoảng cách callback. Chỉ số này không đếm frame bị GPU bỏ qua.

Studio vẫn thay đổi bố cục khi thu sidebar. Kịch bản gọi click từ JavaScript ghi layout shift là 0,8055 ở cả hai bản vì không được tính là input thật. Dịch chuyển quan sát được khi cuộn desktop và mobile đều là 0 trong cả hai lượt so sánh cuối. Đây là số đo trong phòng thử, không phải Core Web Vitals ngoài thực tế.

Một trace bổ sung trên bản sau dùng năm lần nhấn thật qua CDP cho sidebar. Chrome ghi 19 sự kiện Layout, 60 Paint, 62 Layerize và 203 RasterTask. Layout shift quan sát được là 0,00047. Event Timing ghi tối đa 40 ms trong chuỗi input đã lấy mẫu. Trace này không có cặp đo Paint/Raster ở bản trước và không đủ để suy ra INP.

| Gzip theo từng tệp trong bản Consultation | Trước | Sau |
| --- | ---: | ---: |
| JavaScript entry | 130.685 B | 134.251 B |
| Toàn bộ JavaScript | 208.770 B | 212.634 B |
| Toàn bộ CSS | 29.579 B | 31.621 B |

## Kiểm thử và giới hạn

- **TypeScript và production build.** `npm run typecheck`, `npm run build`, `npm run build:consultation` đạt.
- **Lint.** Dự án chưa có script, cấu hình hoặc binary ESLint. Kết quả lint độc lập chưa có.
- **Hồi quy API.** 14/14 bài đạt. Dữ liệu và quyền truy cập được thử trên PGlite cục bộ. Gmail và Web Push dùng dữ liệu giả lập.
- **Desktop.** Mở Lọ cảm xúc, xác nhận dừng hiệu ứng nền ngoài viewport, dùng phím mũi tên đổi tab thông báo và Escape trả focus về nút mở.
- **Mobile.** Drawer khóa cuộn khi mở, bỏ khóa khi đóng và trả focus. Xác nhận màn hình 390 px không cuộn ngang, cùng hồi quy hỗ trợ gấp và Studio ở 320–375 px.
- **Reduced Motion.** Gentle và Minimal lưu được, Minimal áp dụng lại sau tải trang. Mô phỏng tùy chọn hệ điều hành xác nhận chế độ tối giản được ưu tiên và đồng bộ khi hệ điều hành đổi tùy chọn.
- **Hồi quy trình duyệt.** Luồng hỗ trợ gấp và hàng đợi, Hồ sơ đồng hành, khôi phục hộp thư, Moonlit, chuyển đổi cuộc hẹn giữa hai vai trò và gửi hồi âm qua Studio đạt.
- **Giới hạn triển khai.** Shared element áp dụng cho artwork công khai. Thư, lịch hẹn, hồ sơ và thông báo riêng tư dùng hiệu ứng cục bộ. Toast vẫn hiển thị từng thông báo trên cùng một vùng. Select gốc, mục accordion gốc và radio tiếp tục dùng tương tác chuẩn của trình duyệt.
- **Chỉ số cần đo thêm.** INP và CLS ngoài thực tế, rớt frame ở compositor/GPU, heap sau phiên dài, Safari/iOS và thiết bị yếu thật, cũng như tải tin nhắn realtime cường độ cao chưa được đo. Số đo hiện tại chưa đủ để xác nhận 60 FPS trên mọi màn hình.
