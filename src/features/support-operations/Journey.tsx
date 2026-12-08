import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { actionError, api, ensureGuestSession } from '../../app/consultationApi'
import { useEchoFeatureStatus } from '../../app/echoFeatures'
import { useConsultationSync } from '../../app/useConsultationSync'
import { PageHeading, TextLink } from '../../components/ui'
import { dateLabel, statuses, timeLabel, type CaseStatus } from '../../data/demo'
import { RecoveryLink } from '../echo-identity/Identity'
import { SupportFeatureState } from './SupportFeatureState'
import './support-operations.css'

const labels={submitted:'Đã gửi hồ sơ',accepted:'Giáo viên đã tiếp nhận',reply:'Giáo viên gửi hồi âm',
  followup:'Học sinh hồi âm',assessment:'Đã gửi đánh giá tự nguyện',next_follow_up:'Mốc theo dõi tiếp theo',
  urgent_acknowledged:'Giáo viên đã tiếp nhận yêu cầu gấp',urgent_closed:'Đã đóng yêu cầu gấp'}
type Event={id:string;code:string;kind:keyof typeof labels;at:string}
type Case={code:string;topic:string;status:CaseStatus;linked?:boolean;privacy?:string}
type Own={profile:{code:string;active:boolean;createdAt:string}|null;cases:Case[];events:Event[]}
type Overview={code:string;createdAt:string;lastAt:string;caseCount:number}
type Detail={code:string;cases:Case[];events:Event[]}

function Timeline({events,teacher=false}: {events:Event[];teacher?:boolean}) {
  return <section className="paper stack"><h2>Dòng thời gian hỗ trợ</h2>
    {events.length ? <ol className="support-operation-list">{events.map(event=><li key={event.id}>
      <strong>{labels[event.kind]}</strong><p>{dateLabel(event.at)} · {timeLabel(event.at)}</p>
      <TextLink to={(teacher?'/teacher/cases/':'/inbox/')+event.code}>Mở {event.code}</TextLink>
    </li>)}</ol>:<p>Chưa có sự kiện trên các hồ sơ đã liên kết.</p>}
  </section>
}
export function StudentJourney() {
  const feature=useEchoFeatureStatus('journey')
  const [data,setData]=useState<Own>()
  const [revision,setRevision]=useState(0)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [syncError,setSyncError]=useState('')
  const [feedback,setFeedback]=useState('')
  useConsultationSync({enabled:feature==='enabled'&&!busy,scope:'guest-journey:'+revision,read:()=>api<Own>('/guest/journey'),
    receive:result=>{setData(result);setSyncError('')},
    failed:failure=>setSyncError(actionError(failure))})
  async function save(path:string,body:object,success:string) {
    setBusy(true);setError('');setFeedback('')
    try {
      await ensureGuestSession()
      await api('/guest/journey'+path,'PUT',body)
      setFeedback(success);setRevision(value=>value+1)
    }
    catch (failure) {setError(actionError(failure))}
    finally {setBusy(false)}
  }
  return <div className="wrap inner-page stack support-operation support-page">
    <PageHeading title="Hồ sơ đồng hành" description="Bạn chọn có dùng cùng một mã ẩn danh cho những lần trao đổi sau hay không."/>
    <SupportFeatureState status={feature}/>
    {feature==='enabled'&&!data&&!syncError&&<p role="status">Đang tải Hồ sơ đồng hành…</p>}
    {syncError&&<div className="actions support-controls"><p role="alert">{syncError}</p>
      <button className="button secondary" type="button" onClick={()=>setRevision(value=>value+1)}>Tải lại Hồ sơ đồng hành</button>
    </div>}
    {data&&<section className="paper stack journey-consent">
      <div className="support-item-heading"><h2>{data.profile?.code??'Bật Hồ sơ đồng hành'}</h2>
        <span className="support-chip" data-linked={Boolean(data.profile?.active)}>{data.profile?.active?'Đang chia sẻ':data.profile?'Đã tạm dừng':'Chưa bật'}</span></div>
      <p>Khi bật, hồ sơ hỗ trợ gửi từ nay và các liên kết bạn đã giữ sẽ xuất hiện dưới cùng mã. Với hồ sơ cũ chưa từng liên kết, bạn có thể chọn từng mục. Giáo viên chỉ xem các hồ sơ đã được giao cho họ.</p>
      <button className={data.profile?.active?'button secondary':'button primary'} type="button" disabled={busy||Boolean(syncError)}
        onClick={()=>void save('',{active:!data.profile?.active},data.profile?.active?'Đã tạm dừng chia sẻ.':'Đã bật Hồ sơ đồng hành.')}>
        {data.profile?.active?'Tạm dừng chia sẻ Hồ sơ đồng hành':'Đồng ý liên kết các hồ sơ gửi từ nay'}
      </button>
      {error&&<p role="alert">{error}</p>}{feedback&&<p role="status">{feedback}</p>}
    </section>}
    {data?.profile?.active&&<section className="paper stack"><h2>Hồ sơ của bạn</h2>
      {data.cases.length?<ul className="support-operation-list">{data.cases.map(item=><li key={item.code}>
        <div className="support-item-heading"><strong>{item.topic}</strong>
          <span className="support-chip" data-linked={Boolean(item.linked)}>{item.linked?'Đã liên kết':'Chưa liên kết'}</span>
        </div>
        <p className="support-item-meta">{item.code} · {statuses[item.status]}</p>
        <div className="actions support-controls"><TextLink to={'/inbox/'+item.code}>Mở hồ sơ {item.code}</TextLink>
          <button className="button secondary" type="button" disabled={busy||Boolean(syncError)}
            onClick={()=>void save('/cases/'+item.code,{linked:!item.linked},item.linked?'Đã bỏ liên kết '+item.code+'.':'Đã liên kết '+item.code+'.')}>{item.linked?'Bỏ liên kết':'Liên kết hồ sơ này'}</button>
        </div>
      </li>)}</ul>:<p className="muted">Hồ sơ bạn gửi sẽ xuất hiện ở đây.</p>}
    </section>}
    {data?.profile?.active&&<Timeline events={data.events}/>}
    <div className="actions"><TextLink to="/inbox">Về hộp thư</TextLink><RecoveryLink/></div>
  </div>
}

export function TeacherJourney() {
  const feature=useEchoFeatureStatus('journey')
  const {code}=useParams()
  const [revision,setRevision]=useState(0)
  const [response,setResponse]=useState<{code?:string;items?:Overview[];detail?:Detail;error?:string}>()
  useConsultationSync<Detail|{journeys:Overview[]}>({enabled:feature==='enabled',scope:'teacher-journey:'+code+':'+revision,
    read:()=>code ? api<Detail>('/teacher/journeys/'+encodeURIComponent(code)) : api<{journeys:Overview[]}>('/teacher/journeys'),
    receive:result=>setResponse('journeys' in result?{items:result.journeys}:{code,detail:result}),
    failed:failure=>setResponse({code,error:actionError(failure)})})
  const current=response?.code===code?response:undefined
  const {items,detail,error}=current??{}
  return <div className="stack support-operation">
    <PageHeading title={code??'Hồ sơ đồng hành'} description="Hồ sơ có sự đồng ý của học sinh và thuộc phạm vi bạn phụ trách."/>
    <SupportFeatureState status={feature}/>
    {code&&<TextLink to="/teacher/journeys">Tất cả hồ sơ đồng hành</TextLink>}
    {feature==='enabled'&&!current&&<p role="status">Đang tải Hồ sơ đồng hành…</p>}
    {error&&<div className="actions support-controls"><p role="alert">{error}</p>
      <button className="button secondary" type="button" onClick={()=>setRevision(value=>value+1)}>Tải lại Hồ sơ đồng hành</button>
    </div>}
    {detail&&<>
      <section className="paper stack"><h2>Hồ sơ đã liên kết ({detail.cases.length})</h2><ul className="support-operation-list">{detail.cases.map(item=><li key={item.code}>
        <TextLink to={'/teacher/cases/'+item.code}>{item.code} · {item.topic}</TextLink>
        <p>{statuses[item.status]} · {item.privacy}</p><small>Ghi chú chuyên môn có trong chi tiết hồ sơ.</small>
      </li>)}</ul></section>
      <Timeline events={detail.events} teacher/>
    </>}
    {items&&<section className="paper">{items.length?<ul className="support-operation-list">{items.map(item=><li key={item.code}>
      <TextLink to={'/teacher/journeys/'+item.code}>{item.code}</TextLink>
      <p>{item.caseCount} hồ sơ được phân công · Bắt đầu {dateLabel(item.createdAt)} · Gần nhất {dateLabel(item.lastAt)}</p>
    </li>)}</ul>:<p className="muted">Chưa có hồ sơ đồng hành thuộc phạm vi phụ trách.</p>}</section>}
  </div>
}
