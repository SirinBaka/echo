import { StatusLabel } from '../../components/ui'
import { dateLabel, timeLabel, type SupportCase } from '../../data/demo'

export function CaseBrief({item}: {item:SupportCase}) {
  const privacy=item.privacy?.level
  const shareLevel=privacy===1?'Ẩn danh':privacy===2?'Chia sẻ thông tin lớp':privacy===3?'Chủ động chia sẻ danh tính':item.anonymity
  return <section className="paper stack">
    <h2>Tóm tắt hồ sơ</h2>
    <dl className="answer-list">
      <dt>Mã hồ sơ</dt><dd>{item.id}</dd>
      <dt>Chủ đề</dt><dd>{item.topic}</dd>
      <dt>Nhu cầu hỗ trợ</dt><dd>{item.supportNeed}</dd>
      <dt>Hình thức chia sẻ</dt><dd>{shareLevel}</dd>
      <dt>Kênh</dt><dd>Biểu mẫu Lọ cảm xúc</dd>
      <dt>Gửi lúc</dt><dd>{dateLabel(item.createdAt)} · {timeLabel(item.createdAt)}</dd>
      <dt>Tiếp nhận</dt><dd><StatusLabel status={item.status}/></dd>
    </dl>
  </section>
}
