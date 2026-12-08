import { useState } from 'react'
import { actionError, api } from '../../app/consultationApi'
import { useEchoFeature } from '../../app/echoFeatures'
import { useConsultationSync } from '../../app/useConsultationSync'
import { PageHeading } from '../../components/ui'

type Summary = {
  caseCount:number;cardsSent:number|null;cardsAnswered:number|null;beforeCount:number;afterCount:number;pairCount:number
  meanBefore:number|null;meanAfter:number|null;meanChange:number|null
  respondingCases:number;reliefDistribution:Record<number,number>|null
}
export default function Research() {
  const enabled=useEchoFeature('reflectionLab')
  const [summary,setSummary]=useState<Summary>()
  const [error,setError]=useState('')
  useConsultationSync({enabled,scope:'reflection-analytics',intervalMs:30000,
    read:()=>api<Summary>('/teacher/reflection-analytics'),receive:value=>{setSummary(value);setError('')},failed:failure=>setError(actionError(failure)),
  })
  const format=(value:number|null)=>value===null?'Chưa đủ 5 mẫu':value.toLocaleString('vi-VN')
  return <div className="stack">
    <PageHeading title="Thống kê phản hồi tự nguyện" description="Dữ liệu tổng hợp từ các hồ sơ bạn phụ trách. Điểm số do học sinh tự báo cáo."/>
    {error&&<p role="alert">{error}</p>}
    {summary&&<section className="paper stack"><h2>Phiếu trước và sau trao đổi</h2>
      <dl className="answer-list">
        <dt>Hồ sơ có phiếu</dt><dd>{summary.caseCount}</dd>
        <dt>Hồ sơ có phản hồi tự nguyện</dt><dd>{summary.respondingCases}</dd>
        <dt>Phiếu đã trả lời</dt><dd>{summary.cardsAnswered??0} / {summary.cardsSent??0}</dd>
        {Boolean(summary.cardsSent)&&<><dt>Tỷ lệ phản hồi</dt><dd>{new Intl.NumberFormat('vi-VN',{style:'percent',maximumFractionDigits:1}).format((summary.cardsAnswered??0)/summary.cardsSent!)}</dd></>}
        <dt>Điểm trước (mẫu: {summary.beforeCount})</dt><dd>{format(summary.meanBefore)}</dd>
        <dt>Điểm sau (mẫu: {summary.afterCount})</dt><dd>{format(summary.meanAfter)}</dd>
        <dt>Chênh lệch sau trừ trước (cặp: {summary.pairCount})</dt><dd>{format(summary.meanChange)}</dd>
      </dl>
      <p>Chênh lệch chỉ dùng cặp có đủ hai điểm trên cùng hồ sơ.</p>
      <h3>Mức nhẹ nhõm tự báo cáo</h3>
      {summary.reliefDistribution ? <dl className="answer-list">{Object.entries(summary.reliefDistribution).map(([level,count])=><div key={level}><dt>Mức {level} / 5</dt><dd>{count}</dd></div>)}</dl>
        : <p>Phân bố chỉ hiển thị khi mỗi mức đã được chọn có ít nhất 5 mẫu.</p>}
    </section>}
  </div>
}
