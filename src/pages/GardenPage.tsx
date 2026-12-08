import { useId, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { ArrowLeft, Droplets, Flower2, Leaf, Plus } from 'lucide-react'
import { useDemo } from '../app/demoStore'
import { scrollBehavior } from '../app/motionPreference'
import { GrowingPlant, WateringEffect } from '../components/Botanical'
import { Breadcrumb, ButtonLink, Dialog, PageHeading } from '../components/ui'
import type { GardenPlant } from '../data/demo'
import '../styles/garden-courtyard.css'

const species = ['Hoa cúc', 'Lá bạch đàn', 'Hoa dại vàng', 'Hoa hồng phấn', 'Oải hương', 'Bồ công anh']
const stages = ['Hạt giống', 'Nảy mầm', 'Phát triển', 'Nở hoa']
const places = [[28,49.5],[69,49.5],[15,14],[38,14],[62,14],[85,14]] as const
const plantName = (plant:GardenPlant) => plant.name || species[plant.species]

function CourtyardScenery() {
  return <svg className="courtyard-backdrop" viewBox="0 80 960 560" aria-hidden="true" focusable="false">
    <path className="courtyard-ground" d="M0 508C223 500 387 505 550 502s279 5 410 1v137H0Z"/>
    <g className="courtyard-paving">
      <path d="M0 508c247-9 352 0 550-6s264 5 410 1M0 611c192-7 399 3 585-3 126-5 242-1 375 0M132 612l-29 28m272-28-9 28m224-32 14 32m208-34 37 34"/>
      <path d="M31 590h25m145 38h15m451-31h27m199 29h24"/>
    </g>
    <g className="courtyard-sky-mark" transform="translate(0 24)">
      <circle className="courtyard-sun" cx="790" cy="115" r="36"/>
      <path className="courtyard-moon" d="M811 81a36 36 0 1 0 17 58 34 34 0 0 1-17-58Z"/>
    </g>
    <g className="courtyard-botanical">
      <path fill="none" d="M26 353C79 278 74 180 51 85m16 138c15-35 35-59 58-74M64 279c-25-29-37-50-40-75m45 9c-31-19-47-39-53-54m39-55c14-18 19-36 16-54M891 354c-5-48 15-92 45-126m-40 79c-14-12-30-26-33-47m35 29c16-9 32-17 49-18"/>
      <path d="M55 105C38 99 30 83 29 69c18 8 24 19 26 36Zm14-47c-5-16 0-31 9-41 4 16 0 29-9 41Zm55 92c2-17 16-26 31-27-7 14-17 23-31 27Zm-24 24c-3-15 1-26 8-34 4 13 1 25-8 34Zm-41 31c-19 1-31-7-38-20 17 1 29 7 38 20Zm-39-41c-14-3-20-16-19-29 12 7 17 18 19 29Zm13 65c-11 0-23-8-27-18 14 1 22 7 27 18Zm52 40c-1-15 6-27 17-33-1 16-6 27-17 33Zm777-7c-10-5-14-16-13-27 9 5 14 16 13 27Zm67-28c-2-16 5-28 15-35 1 15-5 28-15 35Zm6 41c6-11 15-16 24-16-3 11-13 17-24 16Zm-31 8c-5-13-1-24 8-32 3 14 0 24-8 32Z"/>
    </g>
    <g className="courtyard-bench">
      <path d="M118 382h16v104h-16zM797 382h16v104h-16zM134 443h663v10H134zM98 363h736v18H98zM94 580h15v26H94zM851 580h15v26h-15zM57 562h846v18H57z"/>
      <path fill="none" d="M107 370c41 2 80 1 112-1m517 4 89-1M65 569c55-1 97 1 140 0m572 3 118-2"/>
    </g>
  </svg>
}

function TerracottaPot() {
  return <svg className="courtyard-pot" viewBox="0 0 78 54" aria-hidden="true" focusable="false">
    <ellipse cx="40" cy="51" rx="33" ry="2.2" fill="var(--clay-line)" opacity=".24"/>
    <path d="M9 15 16 42q2 8 10 9h26q8-1 10-9l7-27Z" fill="var(--clay-light)" stroke="var(--clay-line)" strokeWidth="1.2"/>
    <path d="M13 24c5 17 9 23 20 27h-7q-8-1-10-9Z" fill="var(--clay-dark)"/>
    <ellipse cx="39" cy="12" rx="32" ry="8" fill="var(--clay-light)" stroke="var(--clay-line)" strokeWidth="1.1"/>
    <ellipse cx="39" cy="12" rx="27" ry="5.5" fill="var(--clay-soil)"/>
    <path d="M7 12q32 15 64 0v6Q39 32 7 18Z" fill="var(--clay-dark)" stroke="var(--clay-line)" strokeWidth="1"/>
    <path d="M25 32q15 4 30 0m-27 11q9 2 17 1m5-6 5-1" fill="none" stroke="var(--clay-line)" strokeOpacity=".55" strokeLinecap="round"/>
  </svg>
}

function PotArt({plant,watering}:{plant?:GardenPlant;watering:boolean}) {
  return <span className="courtyard-pot-art" aria-hidden="true">
    {plant && <span className="courtyard-growth" key={plant.growthStage}>
      <GrowingPlant stage={plant.growthStage} variant={plant.species} animateGrowth/>
      {watering&&<WateringEffect/>}
    </span>}
    <TerracottaPot/>
  </span>
}

export default function GardenPage() {
  const {plants,plant,water,renamePlant,removePlant,decorate,decoration,resetGarden,error,busy}=useDemo()
  const [mode,setMode]=useState<'care'|'sow'>('care')
  const [selectedId,setSelectedId]=useState<string>()
  const [selection,setSelection]=useState(0)
  const [seedName,setSeedName]=useState('')
  const [editing,setEditing]=useState<{id:string;name:string}>()
  const [confirm,setConfirm]=useState<{kind:'reset'}|{kind:'remove';id:string}>()
  const [watered,setWatered]=useState<{id:string;stage:number}>()
  const [feedback,setFeedback]=useState('')
  const panel=useRef<HTMLElement>(null)
  const seedField=useId()
  const active=mode==='care' ? plants.find(item=>item.id===selectedId)??plants[0] : undefined
  const growing=plants.filter(item=>item.growthStage===3).length
  const target=confirm?.kind==='remove'?plants.find(item=>item.id===confirm.id):undefined

  function openPanel(next:'care'|'sow',id?:string) {
    setMode(next)
    setSelectedId(id)
    setEditing(undefined)
    setFeedback('')
    if(window.matchMedia('(max-width: 760px) and (pointer: coarse)').matches) {
      requestAnimationFrame(()=>panel.current?.scrollIntoView({block:'nearest',behavior:scrollBehavior()}))
    }
  }
  async function sow(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy||plants.length>=places.length) return
    const id=crypto.randomUUID()
    if (await plant(selection,seedName.trim(),id)===false) return
    setSeedName('')
    setMode('care')
    setSelectedId(id)
    setFeedback('Đã gieo hạt.')
  }

  return <div className="wrap inner-page garden-journey">
    <Breadcrumb items={[{label:'Khu vườn'}]}/>
    <div className="garden-journey-head">
      <PageHeading title="Khu vườn của tôi" description="Chọn một chậu để chăm cây hoặc gieo một hạt mới."/>
      <ButtonLink to="/journal" secondary><Leaf size={17} aria-hidden="true"/> Mở nhật ký</ButtonLink>
    </div>
    <div className="garden-summary" aria-label="Tình trạng khu vườn">
      <span>{plants.length} / {places.length} chậu</span>
      <span>{growing} cây đã nở hoa</span>
    </div>

    <div className="garden-journey-layout">
      <section className={'courtyard courtyard--'+decoration} aria-label="Các chậu trong sân vườn">
        <CourtyardScenery/>
        <div className="courtyard-places">
          {places.map(([left,bottom],index)=>{
            const item=plants[index]
            const firstFree=index===plants.length
            const style={'--pot-x':left+'%','--pot-y':bottom+'%'} as CSSProperties
            if(item) return <button className="courtyard-place" style={style} key={item.id} type="button"
              aria-label={'Chăm sóc '+plantName(item)} aria-pressed={active?.id===item.id}
              aria-controls="garden-panel" onClick={()=>openPanel('care',item.id)}>
              <PotArt plant={item} watering={watered?.id===item.id&&watered.stage===item.growthStage}/>
              <span className="courtyard-tag">{plantName(item)}</span>
            </button>
            if(firstFree) return <button className="courtyard-place courtyard-place--empty" style={style} key={index} type="button"
              aria-label="Chọn chậu trống để gieo hạt" aria-controls="garden-panel" onClick={()=>openPanel('sow')}>
              <PotArt watering={false}/><span className="courtyard-plus" aria-hidden="true"><Plus size={17}/></span>
              <span className="courtyard-tag">Chậu trống</span>
            </button>
            return <div className="courtyard-place courtyard-place--rest" style={style} key={index} aria-hidden="true"><PotArt watering={false}/></div>
          })}
        </div>
      </section>

      <section ref={panel} id="garden-panel" className="paper garden-panel stack" aria-labelledby="garden-panel-title">
        {active ? <>
          <div className="garden-panel-title">{active.name&&<span>{species[active.species]}</span>}<h2 id="garden-panel-title">{plantName(active)}</h2></div>
          <ol className="garden-growth-steps" aria-label="Giai đoạn sinh trưởng">
            {stages.map((stage,index)=><li key={stage} className={index<=active.growthStage?'reached':undefined}
              aria-current={index===active.growthStage?'step':undefined}>{stage}</li>)}
          </ol>
          <button className="button primary" disabled={busy||active.growthStage>=3} onClick={async()=>{
            setFeedback('')
            setWatered({id:active.id,stage:active.growthStage+1})
            if(await water(active.id)===false) {setWatered(undefined);return}
            setFeedback(active.growthStage===2?'Cây đã nở hoa.':'Đã tưới cây.')
          }}><Droplets size={17} aria-hidden="true"/> {active.growthStage===3?'Đã nở hoa':'Tưới cây'}</button>
          {editing?.id===active.id ? <form className="stack" onSubmit={async event=>{
            event.preventDefault()
            if (await renamePlant(editing.id,editing.name.trim())!==false) {setEditing(undefined);setFeedback('Đã lưu tên cây.')}
          }}>
            <label className="field">Tên cây<input value={editing.name} autoFocus maxLength={40} onChange={event=>setEditing({...editing,name:event.target.value})}/></label>
            <div className="actions"><button className="button primary" disabled={busy}>Lưu tên cây</button>
              <button className="button secondary" type="button" onClick={()=>setEditing(undefined)}>Hủy</button></div>
          </form> : <div className="garden-panel-actions">
            <button type="button" className="quiet-button" disabled={busy} onClick={()=>setEditing({id:active.id,name:active.name??''})}>Đổi tên</button>
            <button type="button" className="quiet-button" disabled={busy} onClick={()=>setConfirm({kind:'remove',id:active.id})}>Dọn chậu</button>
          </div>}
          {plants.length<places.length&&<button type="button" className="button secondary" disabled={busy} onClick={()=>openPanel('sow')}><Plus size={17}/> Gieo thêm hạt</button>}
        </>:<>
          <h2 id="garden-panel-title">Gieo một hạt giống</h2>
          {!plants.length&&<p>Khu vườn đang chờ hạt giống đầu tiên.</p>}
          <form className="stack" onSubmit={sow}>
            <div className="field"><label htmlFor={seedField}>Loại cây</label><select id={seedField} value={selection} onChange={event=>setSelection(Number(event.target.value))}>{species.map((name,i)=><option key={name} value={i}>{name}</option>)}</select></div>
            <label className="field">Tên cây (tùy chọn)<input value={seedName} maxLength={40} placeholder="Ví dụ Bình yên" onChange={event=>setSeedName(event.target.value)}/></label>
            <button className="button primary" disabled={busy||plants.length>=places.length}><Plus size={17}/> Gieo hạt</button>
          </form>
          {plants.length>0&&<button type="button" className="text-link garden-back" onClick={()=>openPanel('care')}><ArrowLeft size={16}/> Về chăm sóc cây</button>}
        </>}
        <p className="garden-feedback" role="status">{feedback}</p>
        {error&&<p className="field-error" role="alert">{error}</p>}
      </section>
    </div>

    <div className="garden-settings">
      <button className="button secondary" disabled={busy} onClick={decorate}><Flower2 size={17} aria-hidden="true"/> {decoration==='stones'?'Đổi kiểu chậu':'Dùng chậu ban đầu'}</button>
      <button className="quiet-button" disabled={busy||(!plants.length&&decoration==='stones')} onClick={()=>setConfirm({kind:'reset'})}>Đặt lại khu vườn</button>
    </div>
    {confirm&&<Dialog title={confirm.kind==='reset'?'Đặt lại khu vườn?':'Dọn chậu cây này?'} onClose={()=>{if(!busy)setConfirm(undefined)}}>
      <p>{confirm.kind==='reset'?'Các cây và kiểu chậu hiện tại sẽ được đặt lại.':'Chậu '+(target?plantName(target):'này')+' sẽ được lấy khỏi khu vườn.'}</p>
      {error&&<p role="alert">{error}</p>}
      <div className="actions"><button className="button secondary" disabled={busy} onClick={()=>setConfirm(undefined)}>Hủy</button>
        <button className="button primary" disabled={busy} onClick={async()=>{
          const result=confirm.kind==='reset'?await resetGarden():await removePlant(confirm.id)
          if (result===false) return
          setConfirm(undefined)
          setFeedback(confirm.kind==='reset'?'Đã đặt lại khu vườn.':'Đã dọn chậu.')
        }}>{confirm.kind==='reset'?'Đặt lại khu vườn':'Dọn chậu'}</button></div>
    </Dialog>}
  </div>
}
