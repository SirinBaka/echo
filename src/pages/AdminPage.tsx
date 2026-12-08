import { useEffect,useState,type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { actionError,api,liveConsultation } from '../app/consultationApi'
import { useDemo } from '../app/demoStore'
import { SignOut } from '../features/consultation/Access'
import { mondayOf, shiftDate, vietnamDate } from '../features/consultation/appointmentDates'
import { dateLabel,statuses,type CaseStatus } from '../data/demo'

type Staff={id:string;name:string;email:string;officeEmail?:string;role:string;active:boolean}
type Overview={cases:{code:string;status:CaseStatus;queue:string;teacherId?:string;waitingSince?:string}[];
  staff:Staff[];slots:{id:string;teacherId:string;enabled:boolean;booked:boolean;startsAt:string;endsAt:string}[];
  mail:{id:string;code:string;kind:string;hour?:number;attempts:number;result?:string}[];
  audit:{event:string;target:string;actor:string;createdAt:string}[];settings:{dutyTeacher?:string;routes?:Record<string,string>};
  metrics:{status:CaseStatus;count:number;overdue:number}[];replyMinutes?:number;gmailEnabled:boolean}
type Revision={id:string;kind:string;slug:string;version:number;content:object;publishedAt?:string}
type Moderation={code:string;status:string;publicText?:string;submissionText?:string}
const slotStates={open:'Đang mở',held:'Đang giữ chỗ',booked:'Đã đặt',closed:'Đã đóng'}
type AdminSlot={id:string;teacherId:string;startsAt:string;endsAt:string;state:keyof typeof slotStates}
type ReminderList={enabled:boolean;reminders:{id:string;result:string;attempts:number;startsAt:string;teacher:string}[]}
const mailLabels:Record<string,string>={sent:'Đã gửi',closed:'Đã hủy',retry:'Lỗi, chờ thử lại',sending:'Đang gửi',pending:'Đang chờ'}
const tabs=[['overview','Tổng quan'],['staff','Nhân sự'],['cases','Điều phối'],['slots','Khung giờ'],['content','Nội dung'],['mail','Gmail'],['audit','Nhật ký']] as const
type Tab=typeof tabs[number][0]
const stamp=new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'})
const examples={article:{title:'Tiêu đề bài viết',description:'Mô tả ngắn',category:'Cảm xúc',color:'green',minutes:3,plant:0,sections:[['Đề mục','Nội dung đoạn văn']]},page:{title:'Tiêu đề trang',description:'Mô tả ngắn',body:''},postcard:{tag:'Chủ đề',text:'Lời nhắn'}}

function Login() {
  const {consultation}=useDemo()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    setBusy(true);setError('')
    try {
      const user=await consultation.signIn(String(form.get('email')),String(form.get('password')))
      if(!['admin','editor'].includes(user.role)) setError('Tài khoản này chưa có quyền quản trị hoặc biên tập.')
    } catch(e) {setError(actionError(e))}
    finally {setBusy(false)}
  }
  return <form className="paper stack session-form" onSubmit={submit}>
    <h1>Đăng nhập quản trị</h1>
    <label className="field">Email<input required type="email" name="email" autoComplete="username"/></label>
    <label className="field">Mật khẩu<input required type="password" name="password" autoComplete="current-password"/></label>
    {error&&<p role="alert">{error}</p>}
    <button className="button primary" disabled={busy}>Đăng nhập</button>
  </form>
}

export default function AdminPage() {
  const {consultation}=useDemo()
  if(!liveConsultation)return <main className="wrap inner-page"><h1>Quản trị ECHORICAL</h1><p>Mở bản kết nối API để đăng nhập.</p></main>
  if(!consultation.ready)return <main className="wrap inner-page"><p role="status">Đang kiểm tra phiên…</p></main>
  if(consultation.sessionError)return <main className="wrap inner-page"><p role="alert">{consultation.sessionError}</p><button className="button secondary" onClick={consultation.checkSession}>Thử lại</button></main>
  const role=consultation.account?.role
  return role==='admin'||role==='editor'?<Workspace editorOnly={role==='editor'}/>:<main className="wrap inner-page"><Login/></main>
}

function Workspace({editorOnly}:{editorOnly:boolean}) {
  const [tab,setTab]=useState<Tab>(editorOnly?'content':'overview')
  const [overview,setOverview]=useState<Overview>()
  const [revisions,setRevisions]=useState<Revision[]>([])
  const [moderation,setModeration]=useState<Moderation[]>([])
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [kind,setKind]=useState<keyof typeof examples>('article')
  const [slug,setSlug]=useState('')
  const [source,setSource]=useState(JSON.stringify(examples.article,null,2))
  const [draft,setDraft]=useState<Record<string,string>>({})
  const [preview,setPreview]=useState<Revision>()
  const [week,setWeek]=useState(()=>mondayOf(vietnamDate()))
  const [teacherFilter,setTeacherFilter]=useState('')
  const [slotResult,setSlotResult]=useState<{query:string;slots:AdminSlot[]}>()
  const [slotError,setSlotError]=useState('')
  const [reminders,setReminders]=useState<ReminderList>()
  const [refresh,setRefresh]=useState(0)
  const slotQuery=new URLSearchParams({from:week,to:shiftDate(week,7),...(teacherFilter?{teacherId:teacherFilter}:{})}).toString()
  async function load() {
    const [content,queue,summary]=await Promise.all([
      api<{revisions:Revision[]}>('/admin/content'),api<{items:Moderation[]}>('/admin/moderation'),
      editorOnly?Promise.resolve(undefined):api<Overview>('/admin/overview')
    ])
    setRevisions(content.revisions);setModeration(queue.items);setOverview(summary)
  }
  useEffect(()=>{void load().catch(e=>setError(actionError(e)))},[editorOnly])
  useEffect(()=>{
    if(editorOnly||tab!=='slots')return
    let current=true
    setSlotError('')
    void api<{slots:AdminSlot[]}>('/admin/slots?'+slotQuery).then(({slots})=>{if(current)setSlotResult({query:slotQuery,slots})})
      .catch(e=>{if(current)setSlotError(actionError(e))})
    return ()=>{current=false}
  },[editorOnly,tab,slotQuery,refresh])
  useEffect(()=>{
    if(editorOnly||tab!=='mail')return
    let current=true
    void api<ReminderList>('/admin/appointment-reminders').then(data=>{if(current)setReminders(data)})
      .catch(e=>{if(current)setError(actionError(e))})
    return ()=>{current=false}
  },[editorOnly,tab,refresh])
  async function act(work:()=>Promise<unknown>,message='Đã lưu thay đổi.') {
    if(busy)return
    setBusy(true);setError('');setNotice('')
    try {await work();setNotice(message);await load()}
    catch(e){setError(e instanceof SyntaxError?'Nội dung JSON chưa hợp lệ.':actionError(e))}
    finally{setBusy(false);setRefresh(value=>value+1)}
  }
  function fields(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    return Object.fromEntries(new FormData(event.currentTarget))
  }
  const teacherOptions=overview?.staff.filter(s=>s.active&&s.role==='teacher')??[]
  const selectTeacher=(initial?:string,office=false)=><select name="teacherId" defaultValue={initial??''} required><option value="">Chọn giáo viên</option>{teacherOptions.filter(s=>!office||s.officeEmail).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
  return <main className="wrap inner-page stack admin-workspace">
    <header className="section-row"><h1>Quản trị ECHORICAL</h1><div className="actions"><Link to="/">Về website</Link><SignOut/></div></header>
    <nav className="actions" aria-label="Quản trị">{tabs.filter(([id])=>!editorOnly||id==='content').map(([id,label])=><button type="button" className={'button '+(id===tab?'primary':'secondary')} aria-pressed={id===tab} key={id} onClick={()=>setTab(id)}>{label}</button>)}</nav>
    {error&&<p role="alert">{error} <button className="button secondary" onClick={()=>void act(load,'Đã tải lại.')}>Tải lại</button></p>}
    {notice&&<p role="status">{notice}</p>}
    {!overview&&!editorOnly&&!error&&<p role="status">Đang tải dữ liệu…</p>}
    {overview&&tab==='overview'&&<section className="paper stack"><h2>Tình hình hỗ trợ</h2>
      <p>Chờ quá 24 giờ · {overview.metrics.reduce((n,row)=>n+row.overdue,0)}</p><p>Thời gian hồi âm đầu trung bình · {overview.replyMinutes==null?'Chưa có hồi âm':overview.replyMinutes+' phút'}</p>
      <ul>{overview.metrics.map(row=><li key={row.status}>{statuses[row.status]} · {row.count}</li>)}</ul></section>}
    {overview&&tab==='staff'&&<>
      <form className="paper stack" onSubmit={event=>{const f=fields(event);void act(()=>api('/admin/staff','POST',{...f,officeEmail:f.officeEmail||undefined}))}}>
        <h2>Cấp tài khoản nhân sự</h2><label className="field">Họ tên<input name="name" required/></label><label className="field">Email<input name="email" type="email" required/></label>
        <label className="field">Mật khẩu cấp ban đầu<input name="password" type="password" minLength={12} autoComplete="new-password" required/></label>
        <label className="field">Vai trò<select name="role"><option value="teacher">Giáo viên</option><option value="editor">Biên tập viên</option></select></label>
        <label className="field">Gmail công vụ của giáo viên<input name="officeEmail" type="email"/></label><button className="button primary" disabled={busy}>Tạo tài khoản</button>
      </form>
      <form className="paper stack" onSubmit={event=>{const f=fields(event);void act(()=>api('/admin/duty','PUT',f))}}>
        <h2>Gmail trực phòng tư vấn</h2><label className="field">Giáo viên trực có Gmail công vụ{selectTeacher(overview.settings.dutyTeacher,true)}</label><button className="button primary" disabled={busy}>Lưu người trực</button>
      </form>
      <section className="paper stack"><h2>Nhân sự trong đơn vị</h2>{overview.staff.map(s=><div className="section-row" key={s.id}><span>{s.name} · {s.email} · {s.active?'Đang hoạt động':'Đã khóa'}</span>{s.role!=='admin'&&<button className="button secondary" disabled={busy} onClick={()=>void act(()=>api('/admin/staff/'+s.id,'PATCH',{active:!s.active}))}>{s.active?'Khóa tài khoản':'Mở tài khoản'}</button>}</div>)}</section>
    </>}
    {overview&&tab==='cases'&&<section className="paper stack"><h2>Điều phối hồ sơ</h2>
      {(['feedback','connection'] as const).map(queue=><form className="actions" key={queue} onSubmit={event=>{const f=fields(event);void act(()=>api('/admin/queue-routes/'+queue,'PUT',f))}}>
        <label className="field">Phụ trách {queue==='feedback'?'Góc nhìn của tôi':'Tìm người đồng hành'}{selectTeacher(overview.settings.routes?.[queue])}</label><button className="button secondary" disabled={busy}>Lưu định tuyến</button>
      </form>)}{overview.cases.map(c=><form className="actions" key={c.code} onSubmit={event=>{const f=fields(event);void act(()=>api('/admin/case-assignments/'+c.code,'PUT',f))}}>
      <span><strong>{c.code}</strong> · {statuses[c.status]}{c.waitingSince&&' · Đang chờ'}</span><label className="field">Người phụ trách {c.code}{selectTeacher(c.teacherId)}</label><button className="button secondary" disabled={busy}>Lưu phân công</button>
    </form>)}</section>}
    {overview&&tab==='slots'&&<>
      <form className="paper stack" onSubmit={event=>{const f=fields(event);void act(()=>api('/admin/slots','POST',{teacherId:f.teacherId,startsAt:f.start+':00+07:00',endsAt:f.end+':00+07:00'}))}}>
        <h2>Mở lịch tư vấn</h2><label className="field">Giáo viên{selectTeacher()}</label><label className="field">Bắt đầu giờ Việt Nam<input type="datetime-local" name="start" required/></label>
        <label className="field">Kết thúc giờ Việt Nam<input type="datetime-local" name="end" required/></label><button className="button primary" disabled={busy}>Mở khung giờ</button>
      </form>
      <section className="paper stack"><h2>Khung giờ theo tuần</h2>
        <div className="actions">
          <button className="button secondary" onClick={()=>setWeek(shiftDate(week,-7))}>Tuần trước</button>
          <span aria-live="polite">{dateLabel(week)} – {dateLabel(shiftDate(week,6))}</span>
          <button className="button secondary" onClick={()=>setWeek(shiftDate(week,7))}>Tuần tiếp theo</button>
          <button className="quiet-button" onClick={()=>setWeek(mondayOf(vietnamDate()))}>Tuần này</button>
        </div>
        <label className="field">Lọc theo giáo viên<select value={teacherFilter} onChange={e=>setTeacherFilter(e.target.value)}>
          <option value="">Tất cả giáo viên</option>{overview.staff.filter(s=>s.role==='teacher').map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
        </select></label>
        {slotError?<p role="alert">{slotError} <button className="quiet-button" onClick={()=>setRefresh(value=>value+1)}>Tải lại</button></p>:
          slotResult?.query!==slotQuery?<p role="status">Đang tải khung giờ…</p>:!slotResult.slots.length?<p>Tuần này chưa có khung giờ phù hợp.</p>:
          slotResult.slots.map(s=><div className="section-row" key={s.id}>
            <span>{stamp.format(new Date(s.startsAt))} · {overview.staff.find(person=>person.id===s.teacherId)?.name} · {slotStates[s.state]}</span>
            {s.state==='open'?<button className="button secondary" disabled={busy} onClick={()=>void act(()=>api('/admin/slots/'+s.id,'DELETE'))}>Đóng khung giờ</button>:
              (s.state==='held'||s.state==='booked')&&<small className="muted">Có yêu cầu đặt lịch</small>}
          </div>)}
      </section>
    </>}
    {tab==='content'&&<>
      <form className="paper stack" onSubmit={event=>{event.preventDefault();void act(async()=>api('/admin/content','POST',{kind,slug,content:JSON.parse(source)}),'Đã lưu bản nháp.')}}>
        <h2>Soạn nội dung</h2><label className="field">Loại nội dung<select value={kind} onChange={e=>{const next=e.target.value as keyof typeof examples;setKind(next);setSource(JSON.stringify(examples[next],null,2))}}><option value="article">Bài viết</option><option value="page">Trang công khai</option><option value="postcard">Bưu thiếp</option></select></label>
        <label className="field">Đường dẫn ngắn<input required value={slug} onChange={e=>setSlug(e.target.value)} placeholder="ve-chung-minh"/></label>
        <label className="field">Nội dung JSON<textarea rows={9} required value={source} onChange={e=>setSource(e.target.value)}/></label><button className="button primary" disabled={busy}>Lưu bản nháp</button>
      </form>
      <section className="paper stack"><h2>Các phiên bản</h2>{revisions.map(r=><div className="actions" key={r.id}><span>{r.slug} · Bản {r.version} · {r.publishedAt?'Đã xuất bản':'Bản nháp'}</span>
        <button className="button secondary" onClick={()=>setPreview(r)}>Xem trước</button><button className="button secondary" disabled={busy} onClick={()=>void act(()=>api('/admin/content/'+r.id+'/publish','POST'),'Đã xuất bản.')}>Xuất bản</button></div>)}
        {preview&&<pre className="preserve-text">{JSON.stringify(preview.content,null,2)}</pre>}</section>
      <section className="paper stack"><h2>Kiểm duyệt Ánh sáng nhỏ</h2>{moderation.map(r=><div className="stack" key={r.code}><strong>{r.code} · {({pending:'Chờ duyệt',published:'Công khai',rejected:'Đã từ chối'} as Record<string,string>)[r.status]}</strong>
        {r.submissionText&&<p className="preserve-text">{r.submissionText}</p>}
        <label className="field">Bản đã biên tập<textarea value={draft[r.code]??r.publicText??''} maxLength={1500} onChange={e=>setDraft({...draft,[r.code]:e.target.value})}/></label>
        <div className="actions"><button className="button primary" disabled={busy||!(draft[r.code]??r.publicText)?.trim()} onClick={()=>void act(()=>api('/admin/moderation/'+r.code,'PUT',{status:'published',text:draft[r.code]??r.publicText}))}>Duyệt công khai</button>
          <button className="button secondary" disabled={busy} onClick={()=>void act(()=>api('/admin/moderation/'+r.code,'PUT',{status:'rejected'}))}>Từ chối</button></div>
      </div>)}</section>
    </>}
    {overview&&tab==='mail'&&<section className="paper stack"><h2>Gmail công vụ</h2><p>{overview.gmailEnabled?'Đã cấu hình kết nối':'Chưa cấu hình kết nối'}</p>
      {overview.mail.map(m=><div className="section-row" key={m.id}><span>{m.code} · {m.hour?m.hour+' giờ':m.kind} · {m.result==='sent'?'Đã gửi':m.result==='closed'?'Đã hủy':m.result==='retry'?'Lỗi':'Đang chờ'} · {m.attempts} lần thử</span>
        {m.result==='retry'&&<button className="button secondary" disabled={busy} onClick={()=>void act(()=>api('/admin/mail/'+m.id+'/retry','POST'))}>Thử lại</button>}</div>)}
      <h3>Email nhắc lịch tư vấn</h3>
      {reminders&&<>
        <p>{reminders.enabled?'Đang gửi email nhắc lịch':'Chưa bật gửi email nhắc lịch'}</p>
        {!reminders.reminders.length&&<p>Chưa có email nhắc lịch.</p>}
        {reminders.reminders.map(item=><p key={item.id}>{stamp.format(new Date(item.startsAt))} · {item.teacher} · {mailLabels[item.result]} · {item.attempts} lần thử</p>)}
      </>}
      <button className="button secondary" disabled={busy} onClick={()=>setRefresh(value=>value+1)}>Cập nhật kết quả</button>
    </section>}
    {overview&&tab==='audit'&&<section className="paper stack"><h2>Nhật ký thao tác</h2>{overview.audit.map((a,i)=><p key={i}>{stamp.format(new Date(a.createdAt))} · {a.actor} · {a.event} · {a.target}</p>)}</section>}
  </main>
}
