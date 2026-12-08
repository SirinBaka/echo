import { useEffect, useState } from 'react'
import { actionError, api, ensureGuestSession } from '../../app/consultationApi'
import { useEchoFeature } from '../../app/echoFeatures'

export function UnreadReminder() {
  const available=useEchoFeature('backgroundSupport')
  const [checked,setChecked]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    if (!available) return
    let active=true
    void api<{enabled:boolean}>('/guest/support-reminders').then(result=>{if(active)setChecked(result.enabled)}).catch(()=>{})
    return ()=>{active=false}
  },[available])
  if (!available) return null
  async function change(enabled:boolean) {
    setBusy(true);setError('')
    try {await ensureGuestSession();await api('/guest/support-reminders','PUT',{enabled});setChecked(enabled)}
    catch (failure) {setError(actionError(failure))}
    finally {setBusy(false)}
  }
  return <div className="stack">
    <label className="choice"><input type="checkbox" checked={checked} disabled={busy} onChange={event=>void change(event.target.checked)}/> Nhắc tôi khi còn thư hồi âm chưa đọc</label>
    {error&&<p role="alert">{error}</p>}
  </div>
}
