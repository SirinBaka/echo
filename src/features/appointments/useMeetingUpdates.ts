import { useEffect, useState } from 'react'

export function useMeetingUpdates(enabled: boolean, guest = false) {
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    if(!enabled||typeof EventSource==='undefined')return
    const events=new EventSource(guest?'/api/v1/guest/events':'/api/v1/events')
    events.onmessage=message=>{
      if(JSON.parse(message.data).kind==='appointment')setRevision(value=>value+1)
    }
    return ()=>events.close()
  },[enabled,guest])
  return revision
}
