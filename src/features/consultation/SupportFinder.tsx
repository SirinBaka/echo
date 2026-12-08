import { ArrowRight, CalendarDays, Compass, Feather, HandHeart, Mail } from 'lucide-react'
import { useState } from 'react'
import { liveConsultation } from '../../app/consultationApi'
import { ButtonLink } from '../../components/ui'

const links = {
  share: {icon:Feather, label:'Gửi một tâm sự', path:'/jars/dieu-chua-kip-noi', action:'Mở lọ Điều chưa kịp nói', detail:'Viết điều bạn muốn chia sẻ với người đồng hành.'},
  companion: {icon:HandHeart, label:'Tìm người đồng hành', path:'/jars/tim-nguoi-dong-hanh', action:'Mở lọ Tìm người đồng hành', detail:'Xem các lựa chọn kết nối để được lắng nghe.'},
  inbox: {icon:Mail, label:'Đọc hồi âm', path:'/inbox', action:'Mở Botanical Letters', detail:'Đọc thư trên trình duyệt bạn đã dùng để gửi hồ sơ.'},
  appointment: {icon:CalendarDays, label:'Đặt lịch tư vấn', path:'/appointment', action:'Mở lịch tư vấn', detail:'Chọn thời gian phù hợp để trao đổi cùng phòng tư vấn.'},
  support: {icon:Compass, label:'Xem thông tin hỗ trợ', path:'/support#support-options', action:'Xem thông tin hỗ trợ', detail:'Đọc hướng dẫn liên hệ người lớn và các lựa chọn của trường.'},
}
type Choice = keyof typeof links
const choices = Object.keys(links) as Choice[]

export function SupportFinder() {
  const [selected,setSelected] = useState<Choice>('share')
  const destination = selected==='appointment' && liveConsultation
    ? {...links.appointment,action:'Mở lịch tư vấn',detail:'Xem khung giờ do phòng tư vấn công bố.'}
    : links[selected]

  return <section id="find-support" className="paper support-finder" aria-labelledby="find-support-title">
    <h2 id="find-support-title">Tìm nơi hỗ trợ</h2>
    <p>Chọn điều bạn cần để tìm đúng chỗ trong ECHORICAL.</p>
    <div className="support-directions">
      <div className="support-directions-list" role="group" aria-label="Bạn đang tìm gì?">
        {choices.map(choice => {
          const {icon:Icon,label}=links[choice]
          return <button type="button" key={choice} aria-pressed={selected===choice} aria-controls="support-destination" onClick={() => setSelected(choice)}>
            <Icon size={19} strokeWidth={1.55} aria-hidden="true"/><span>{label}</span><ArrowRight size={16} aria-hidden="true"/>
          </button>
        })}
      </div>
      <div id="support-destination" className="support-destination" aria-live="polite" aria-atomic="true">
        <div key={selected} className="support-destination-content">
          <destination.icon size={25} strokeWidth={1.35} aria-hidden="true"/>
          <h3>{destination.label}</h3>
          <p>{destination.detail}</p>
          <ButtonLink to={destination.path} arrow>{destination.action}</ButtonLink>
        </div>
      </div>
    </div>
  </section>
}
