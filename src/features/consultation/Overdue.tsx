import { Link } from 'react-router-dom'
import { dateLabel, timeLabel, type SupportCase } from '../../data/demo'

export const overdueCases=(items:SupportCase[],now=Date.now())=>items.filter(item=>item.waitingSince && now-Date.parse(item.waitingSince)>=86400000)
  .sort((a,b)=>(a.waitingSince??'').localeCompare(b.waitingSince??''))

export function OverdueQueue({items}: {items:SupportCase[]}) {
  const now=Date.now()
  const overdue=overdueCases(items,now)
  return <section className="paper stack overdue-queue" aria-labelledby="overdue-heading">
    <h2 id="overdue-heading">Quá 24 giờ chưa phản hồi</h2>
    {overdue.length ? <ul>{overdue.map(item=><li key={item.id}><Link to={'/teacher/cases/'+item.id}>{item.id} · {item.topic}</Link>
      {item.waitingSince && <small>Đã chờ {Math.floor((now-Date.parse(item.waitingSince))/3600000)} giờ · từ {dateLabel(item.waitingSince)} lúc {timeLabel(item.waitingSince)}</small>}</li>)}</ul> :
      <p className="muted">Hiện chưa có hồ sơ ẩn danh quá hạn.</p>}
  </section>
}
