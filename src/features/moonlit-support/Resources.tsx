import { useState, type FormEvent } from 'react'
import { actionError, api } from '../../app/consultationApi'
import { useEchoFeature } from '../../app/echoFeatures'
import { useConsultationSync } from '../../app/useConsultationSync'
import { PageHeading } from '../../components/ui'

const categories={calm:'Tự chăm sóc',listening:'Kết nối và lắng nghe',school:'Hỗ trợ tại trường'}
type Category=keyof typeof categories
type Draft={title:string;description:string;category:Category;url:string}
type Resource=Draft & {id:string}
type StudioResource=Resource & {publishedAt:string|null;updatedAt:string}
const blank:Draft={title:'',description:'',category:'calm',url:''}
const path='/teacher/support-resources'

function DisplayResource({resource}: {resource:Draft}) {
  return <div className="stack">
    <h3>{resource.title}</h3><small>{categories[resource.category]}</small>
    <p className="preserve-text">{resource.description}</p>
    {/^https:\/\//i.test(resource.url)&&<a className="text-link" rel="noreferrer" href={resource.url}>Mở tài nguyên</a>}
  </div>
}

export function PublishedResources({need}: {need:string}) {
  const [resources,setResources]=useState<Resource[]>([])
  useConsultationSync({scope:'moonlit-resources',intervalMs:30000,read:()=>api<{resources:Resource[]}>('/support-resources'),
    receive:result=>setResources(result.resources),failed:()=>setResources([])})
  const shown=resources.filter(item=>need==='stress'?item.category==='calm':need==='listen'?item.category!=='calm':true)
  if (!shown.length) return null
  return <section className="moonlit-panel stack"><h2>Tài nguyên do nhà trường công bố</h2>
    {shown.map(resource=><DisplayResource key={resource.id} resource={resource}/>)}
  </section>
}

export default function Resources() {
  const enabled=useEchoFeature('moonlitSupport')
  const [list,setList]=useState<StudioResource[]>([])
  const [draft,setDraft]=useState<Draft>(blank)
  const [edit,setEdit]=useState<string>()
  const [preview,setPreview]=useState(false)
  const [publication,setPublication]=useState<StudioResource>()
  const [revision,setRevision]=useState(0)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useConsultationSync({enabled,scope:'studio-resources:'+revision,intervalMs:20000,read:()=>api<{resources:StudioResource[]}>(path),
    receive:result=>setList(result.resources),failed:failure=>setError(actionError(failure))})
  async function run(work:()=>Promise<unknown>) {
    setBusy(true);setError('')
    try {await work();setRevision(value=>value+1)}
    catch (failure) {setError(actionError(failure))}
    finally {setBusy(false)}
  }
  function submit(event:FormEvent) {
    event.preventDefault()
    void run(async()=>{
      await api(edit?path+'/'+edit:path,edit?'PUT':'POST',draft)
      setDraft(blank);setEdit(undefined);setPreview(false)
    })
  }
  return <div className="stack">
    <PageHeading title="Tài nguyên hỗ trợ" description="Soạn thảo, xem trước và công bố tài nguyên trong Khoảng lặng ngoài giờ."/>
    {enabled&&<>
      <form className="paper stack" onSubmit={submit}><h2>{edit?'Sửa tài nguyên':'Thêm tài nguyên'}</h2>
        <label className="field">Tiêu đề<input required maxLength={100} value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
        <label className="field">Mô tả<textarea required rows={3} maxLength={800} value={draft.description} onChange={event=>setDraft({...draft,description:event.target.value})}/></label>
        <label className="field">Danh mục<select value={draft.category} onChange={event=>setDraft({...draft,category:event.target.value as Category})}>
          {Object.entries(categories).map(([id,title])=><option key={id} value={id}>{title}</option>)}
        </select></label>
        <label className="field">Địa chỉ HTTPS<input type="url" required maxLength={500} value={draft.url} onChange={event=>setDraft({...draft,url:event.target.value})}/></label>
        <div className="actions">
          <button type="button" className="button secondary" onClick={()=>setPreview(!preview)}>{preview?'Đóng xem trước':'Xem trước'}</button>
          <button className="button primary" disabled={busy}>Lưu bản nháp</button>
          {edit&&<button type="button" className="button secondary" onClick={()=>{setEdit(undefined);setDraft(blank);setPreview(false)}}>Hủy sửa</button>}
        </div>
        {edit&&<p>Lưu chỉnh sửa sẽ ẩn phiên bản hiện tại đến khi công bố lại.</p>}
        {preview&&<DisplayResource resource={draft}/>}
      </form>
      {list.map(resource=><article key={resource.id} className="paper stack">
        <DisplayResource resource={resource}/>
        <small>{resource.publishedAt?'Đang công bố':'Bản nháp'}</small>
        <div className="actions">
          <button type="button" className="button secondary" disabled={busy} onClick={()=>{
            const {title,description,category,url}=resource
            setEdit(resource.id);setDraft({title,description,category,url});setPreview(false)
          }}>Chỉnh sửa</button>
          <button type="button" className="button secondary" disabled={busy} onClick={()=>setPublication(resource)}>
            {resource.publishedAt?'Ẩn tài nguyên':'Xem để công bố'}
          </button>
        </div>
        {publication?.id===resource.id&&<>
          <p>{publication.publishedAt?'Xác nhận ẩn mục này khỏi trang công khai.':'Xác nhận nội dung và liên kết đã được nhà trường duyệt để công bố.'}</p>
          <DisplayResource resource={publication}/>
          <div className="actions">
            <button type="button" className="button primary" disabled={busy} onClick={()=>void run(async()=>{
              await api(path+'/'+publication.id,'PATCH',{approved:true,publish:!publication.publishedAt,updatedAt:publication.updatedAt});setPublication(undefined)
            })}>Xác nhận</button><button type="button" className="button secondary" onClick={()=>setPublication(undefined)}>Hủy</button>
          </div>
        </>}
      </article>)}
    </>}
    {error&&<p role="alert">{error}</p>}
  </div>
}
