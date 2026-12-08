import { BotanicalBranch, BotanicalDivider } from '../components/Botanical'
import { Breadcrumb, ButtonLink, DemoNotice, PageHeading, TextLink } from '../components/ui'
import { useSiteContent } from '../app/siteContent'
import { SupportFinder } from '../features/consultation/SupportFinder'
import { liveConsultation } from '../app/consultationApi'
import { TeacherProfile } from '../features/home/sections'
import { MoonlitLink } from '../features/moonlit-support/MoonlitSupport'
import { UrgentLink } from '../features/support-operations/SupportLinks'

export function AboutPage() {
  const {pages}=useSiteContent()
  return <><div className="wrap inner-page"><Breadcrumb items={[{label: 'Về chúng mình'}]}/>
    <div className="info-grid"><PageHeading eyebrow="Dự án khoa học kỹ thuật" title={pages.about?.title ?? 'Bản hòa âm của thế giới cảm xúc'} description={pages.about?.description ?? 'ECHORICAL là một không gian hỗ trợ kết nối tâm lý học đường dành cho học sinh Việt Nam.'}/><div className="info-art"><BotanicalBranch/></div></div>
    <div className="prose"><h2>Healing Garden</h2>{pages.about?.body&&<p className="preserve-text">{pages.about.body}</p>}<p>Khu vườn cảm xúc bắt đầu từ một ý tưởng nhỏ. Mỗi cảm xúc là một hạt giống cần được lắng nghe, chăm sóc và trân trọng. Bạn có thể chọn cách sẻ chia phù hợp với mình.</p><p>Mọi cảm xúc đều có âm vang. Mọi tiếng lòng đều xứng đáng được lắng nghe.</p><TextLink to="/teacher/login">Đăng nhập góc giáo viên</TextLink></div>
  </div><TeacherProfile/></>
}

export function SupportPage() {
  const {pages}=useSiteContent()
  return <div className="wrap inner-page"><Breadcrumb items={[{label: 'Thông tin hỗ trợ'}]}/>
    <PageHeading title={pages.support?.title ?? 'Bạn cần được hỗ trợ ngay?'} description={pages.support?.description ?? 'Bạn có thể tìm một người lớn đáng tin cậy để cùng xử lý điều đang xảy ra.'}/>
    <SupportFinder/>
    <UrgentLink button/>
    <MoonlitLink/>
    {pages.support?.body&&<p className="preserve-text">{pages.support.body}</p>}
    <div id="support-options" className="paper prose" tabIndex={-1}><h2>Khi bạn hoặc người khác gặp nguy hiểm</h2><ol><li>Hãy báo ngay cho cha mẹ, giáo viên hoặc người phụ trách tại trường.</li><li>Nếu có thể, hãy di chuyển đến nơi an toàn, có người hỗ trợ.</li><li>Nếu có nguy hiểm tức thời, hãy liên hệ dịch vụ khẩn cấp tại địa phương.</li></ol>
    <DemoNotice>ECHORICAL không phải dịch vụ cấp cứu. Giáo viên không trực tuyến 24/7. Hãy tìm trợ giúp trực tiếp nếu cần hỗ trợ ngay.</DemoNotice>
    <p>Tại Việt Nam, khi có sự cố hoặc tình huống nguy cấp, có thể gọi <a href="tel:112">112</a>. <a href="https://xaydungchinhsach.chinhphu.vn/nhung-dieu-can-biet-ve-tong-dai-112-so-dien-thoai-tiep-nhan-thong-tin-va-noi-dung-thong-tin-ve-su-co-tham-hoa-119250714134442873.htm">Thông tin từ Cổng Thông tin điện tử Chính phủ</a>.</p>
    <h2>Khi bạn muốn có người lắng nghe</h2><p>Bạn có thể hỏi người phụ trách tại trường về cách trao đổi với giáo viên tâm lý học đường hoặc xem các khung giờ do phòng tư vấn công bố.</p>
    <ButtonLink to="/appointment" arrow>Xem lịch tư vấn</ButtonLink></div>
  </div>
}

export function PrivacyPage() {
  const {pages}=useSiteContent()
  return <div className="wrap inner-page"><Breadcrumb items={[{label: 'Quyền riêng tư'}]}/><PageHeading title={pages.privacy?.title ?? 'Quyền riêng tư'} description={pages.privacy?.description ?? 'Bạn có quyền quyết định khi nào muốn chia sẻ và muốn chia sẻ bao nhiêu.'}/><div className="paper prose">{pages.privacy?.body&&<p className="preserve-text">{pages.privacy.body}</p>}<h2>Hồ sơ và hồi âm</h2><p>Hồ sơ và thư được lưu trên máy chủ. Bạn xem thư bằng cookie của trình duyệt đã gửi hồ sơ. Giáo viên cần đăng nhập và có quyền để đọc thư. Với lựa chọn ẩn danh, Studio không hiển thị danh tính tài khoản của bạn. Cân nhắc trước khi tự ghi thông tin nhận diện trong biểu mẫu.</p><h2>Gmail và điều hướng hỗ trợ</h2><p>Email báo sự kiện chỉ chứa mã hồ sơ và đường dẫn. Giáo viên trả lời qua Gmail thì nội dung họ nhập đi qua Gmail trước khi vào ECHORICAL. Mục Tìm nơi hỗ trợ chỉ dùng lựa chọn có sẵn để dẫn đường.</p><h2>Không gian cá nhân</h2><p>Nhật ký, cây, bưu thiếp và lịch được lưu theo phiên khách. Giáo viên chỉ xem yêu cầu lịch được giao.</p></div></div>
}

export function NotFoundPage() {
  return <div className="wrap missing-page centered"><BotanicalBranch/><BotanicalDivider/><PageHeading title="Có lẽ bạn đã đi lạc trong khu vườn." description="Bạn có thể quay về trang chủ và chọn một lối đi khác."/><ButtonLink to="/" arrow>Quay về trang chủ</ButtonLink></div>
}
