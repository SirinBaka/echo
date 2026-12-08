import { ArrowDown, ArrowRight, Feather, HandHeart, Sprout } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BotanicalDivider } from '../../components/Botanical'
import { ScrollReveal } from '../../components/MotionElements'

const choices = [
  {
    title: 'Mình muốn viết',
    description: 'Viết vài dòng về điều đang ở trong lòng bạn.',
    to: '/jars/dieu-chua-kip-noi',
    Icon: Feather,
    Arrow: ArrowRight,
  },
  {
    title: 'Mình muốn có người lắng nghe',
    description: 'Xem cách gửi yêu cầu kết nối với người đồng hành. Đây là trải nghiệm demo.',
    to: '/jars/tim-nguoi-dong-hanh',
    Icon: HandHeart,
    Arrow: ArrowRight,
  },
  {
    title: 'Mình chỉ muốn xem qua',
    description: 'Dạo qua những chiếc lọ cảm xúc theo nhịp của bạn.',
    to: '/#five-jars',
    Icon: Sprout,
    Arrow: ArrowDown,
  },
]

export function NeedGuide() {
  return (
    <section className="wrap need-guide" aria-labelledby="need-guide-title">
      <ScrollReveal className="need-guide-intro">
        <h2 id="need-guide-title">Bắt đầu từ điều bạn cần</h2>
        <p>Bạn có thể chọn cách phù hợp với mình lúc này. Bạn cũng có thể xem qua và quyết định sau.</p>
        <div className="actions">
          <Link className="text-link" to="/appointment">Đặt lịch tư vấn</Link>
          <Link className="text-link" to="/inbox">Mở hộp thư</Link>
        </div>
        <BotanicalDivider/>
      </ScrollReveal>

      <ul className="need-guide-list">
        {choices.map(({title, description, to, Icon, Arrow}) => (
          <li key={to} data-scroll-reveal="type">
            <Link className="need-guide-link" to={to}>
              <span className="need-guide-icon"><Icon size={21} strokeWidth={1.55} aria-hidden="true"/></span>
              <span className="need-guide-copy">
                <strong>{title}</strong>
                <span>{description}</span>
              </span>
              <Arrow className="need-guide-arrow" size={19} strokeWidth={1.55} aria-hidden="true"/>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
