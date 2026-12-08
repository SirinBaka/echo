import { useEffect, useRef, useState } from 'react'

const layers = {rain:'Mưa nhẹ',wind:'Gió qua tán lá',waves:'Sóng chậm'} as const
type Layer = keyof typeof layers
type Playing = {source:AudioBufferSourceNode; gain:GainNode}

function soundBuffer(context:AudioContext,layer:Layer) {
  const seconds=8
  const buffer=context.createBuffer(1,context.sampleRate*seconds,context.sampleRate)
  const samples=buffer.getChannelData(0)
  let low=0
  for (let i=0;i<samples.length;i++) {
    const time=i/context.sampleRate
    const noise=Math.random()*2-1
    low=.985*low+.015*noise
    const fade=Math.min(1,time*10,(seconds-time)*10)
    const swell=(1-Math.cos(time*Math.PI/2))/2
    samples[i]=fade*(layer==='rain' ? noise*.13+low*.25 : layer==='wind' ? low*(.45+.45*swell) : (noise*.03+low)*(.2+.65*swell))
  }
  return buffer
}

export default function Sounds() {
  const context=useRef<AudioContext>(null)
  const active=useRef(new Map<Layer,Playing>())
  const panel=useRef<HTMLDivElement>(null)
  const [playing,setPlaying]=useState<Layer[]>([])
  const [volumes,setVolumes]=useState<Record<Layer,number>>({rain:.35,wind:.35,waves:.35})
  const [timer,setTimer]=useState('')
  const [scene,setScene]=useState('night')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const mounted=useRef(false)
  function stopAll() {
    active.current.forEach(({source})=>source.stop())
    active.current.clear()
    setPlaying([])
  }
  useEffect(()=>{
    mounted.current=true
    return ()=>{
      mounted.current=false
      active.current.forEach(({source})=>source.stop())
      active.current.clear()
      void context.current?.close()
      context.current=null
    }
  },[])
  useEffect(()=>{
    if (!timer || !playing.length) return
    const timeout=window.setTimeout(stopAll,Number(timer)*60000)
    return ()=>window.clearTimeout(timeout)
  },[timer,Boolean(playing.length)])
  async function toggle(layer:Layer) {
    const current=active.current.get(layer)
    if (current) {
      current.source.stop()
      active.current.delete(layer)
      setPlaying([...active.current.keys()])
      return
    }
    setBusy(true)
    setError('')
    try {
      const audio=context.current??=new AudioContext()
      await audio.resume()
      if (!mounted.current) return
      const source=audio.createBufferSource()
      const gain=audio.createGain()
      source.buffer=soundBuffer(audio,layer)
      source.loop=true
      gain.gain.value=volumes[layer]*.5
      source.connect(gain).connect(audio.destination)
      source.onended=()=>{source.disconnect();gain.disconnect()}
      source.start()
      active.current.set(layer,{source,gain})
      setPlaying([...active.current.keys()])
    } catch {if (mounted.current) setError('Trình duyệt chưa phát được âm thanh.')}
    finally {if (mounted.current) setBusy(false)}
  }
  return <div ref={panel} className="stack moon-sound-panel" data-scene={scene}>
    <p>Chọn âm thanh tổng hợp dịu nhẹ. Bạn có thể nghe từng lớp hoặc phối nhiều lớp.</p>
    {(Object.entries(layers) as [Layer,string][]).map(([layer,label])=><div className="actions" key={layer}>
      <button type="button" className="button secondary" disabled={busy} aria-pressed={playing.includes(layer)} onClick={()=>void toggle(layer)}>{playing.includes(layer)?'Tạm dừng':'Phát'} {label.toLowerCase()}</button>
      <label className="field">Âm lượng {label.toLowerCase()}<input type="range" min="0" max="1" step=".05" value={volumes[layer]} onChange={event=>{
        const value=Number(event.target.value)
        setVolumes({...volumes,[layer]:value})
        const gain=active.current.get(layer)?.gain.gain
        if (gain && context.current) gain.setTargetAtTime(value*.5,context.current.currentTime,.05)
      }}/></label>
    </div>)}
    <div className="actions">
      <label className="field">Hẹn giờ tắt<select value={timer} onChange={event=>setTimer(event.target.value)}>
        <option value="">Không hẹn giờ</option><option value="5">5 phút</option><option value="15">15 phút</option><option value="30">30 phút</option>
      </select></label>
      <label className="field">Khung cảnh<select value={scene} onChange={event=>setScene(event.target.value)}>
        <option value="night">Vườn đêm</option><option value="moss">Rừng xanh</option>
      </select></label>
    </div>
    <div className="actions"><button type="button" className="button secondary" disabled={!playing.length||busy} onClick={stopAll}>Tắt toàn bộ</button>
      {document.fullscreenEnabled&&<button type="button" className="button secondary" onClick={()=>void (
        document.fullscreenElement ? document.exitFullscreen() : panel.current?.requestFullscreen()
      )?.catch(()=>setError('Trình duyệt chưa mở được toàn màn hình.'))}>Đổi chế độ toàn màn hình</button>}
    </div>
    {error&&<p role="alert">{error}</p>}
  </div>
}
