import { useEffect, useEffectEvent } from 'react'

export function useConsultationSync<T>({enabled=true, scope, read, receive, failed, intervalMs=5000}: {
  enabled?: boolean
  scope: string
  read: () => Promise<T>
  receive: (data:T) => void
  failed?: (error:unknown) => void
  intervalMs?: number
}) {
  const fetchLatest=useEffectEvent(read)
  const accept=useEffectEvent(receive)
  const reject=useEffectEvent((error:unknown)=>failed?.(error))
  useEffect(()=>{
    if(!enabled)return
    let active=true
    let loading=false
    async function refresh() {
      if(!active||loading||document.hidden)return
      loading=true
      try {
        const data=await fetchLatest()
        if(active)accept(data)
      } catch(error) {
        if(active)reject(error)
      } finally {
        loading=false
      }
    }
    void refresh()
    const timer=window.setInterval(refresh,intervalMs)
    document.addEventListener('visibilitychange',refresh)
    window.addEventListener('focus',refresh)
    window.addEventListener('online',refresh)
    return ()=>{
      active=false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange',refresh)
      window.removeEventListener('focus',refresh)
      window.removeEventListener('online',refresh)
    }
  },[enabled,scope,intervalMs])
}
