import { useEffect,useRef,useState } from 'react'
import { actionError, api, ensureGuestSession, liveConsultation } from './consultationApi'
import type { GardenPlant, JournalEntry, MoodEntry } from '../data/demo'

type State={mood:MoodEntry|null;journal:JournalEntry[];plants:GardenPlant[];decoration:string;cards:string[]}
const empty:State={mood:null,journal:[],plants:[],decoration:'stones',cards:[]}
export function usePersonalState() {
  const [data,setData]=useState(empty)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const revision=useRef(0)
  const pending=useRef(false)
  useEffect(()=>{
    if(!liveConsultation) return
    const start=revision.current
    let active=true
    void api<State>('/guest/personal').then(value=>{if(active && revision.current===start)setData(value)})
      .catch(err=>{if(active && revision.current===start)setError(actionError(err))})
    return ()=>{active=false}
  },[])
  async function change(payload:Record<string,unknown>) {
    if(pending.current) return false
    pending.current=true
    revision.current++
    setError('')
    setBusy(true)
    try {
      await ensureGuestSession()
      setData(await api<State>('/guest/personal','POST',payload))
      return true
    } catch(err) {setError(actionError(err));return false}
    finally {pending.current=false;setBusy(false)}
  }
  return {...data,error,busy,change}
}
