import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { SupportCase } from '../data/demo'
import { actionError, api, ApiError, liveConsultation } from './consultationApi'
import { useConsultationSync } from './useConsultationSync'

export type Account = {role: 'student' | 'teacher' | 'admin' | 'editor'; name: string}
export type SyncState = 'connecting' | 'connected' | 'disconnected'

export function useConsultation() {
  const {pathname}=useLocation()
  const studio=/^\/teacher(?:\/|$)/.test(pathname)
  const guestInbox=/^\/inbox(?:\/|$)/.test(pathname) && pathname!=='/inbox/recover'
  const [guest,setGuest]=useState<{cases:SupportCase[]; ready:boolean; error:string}>({cases:[],ready:false,error:''})
  const [account, setAccount] = useState<Account | null>(null)
  const [ready, setReady] = useState(!liveConsultation)
  const [sessionError, setSessionError] = useState('')
  const [cases, setCases] = useState<SupportCase[]>([])
  const [caseError, setCaseError] = useState('')
  const [caseReady, setCaseReady] = useState(false)
  const [syncState, setSyncState] = useState<SyncState>('connecting')
  const [revision, refresh] = useState(0)
  const reload = useCallback(() => refresh(value => value + 1), [])

  useEffect(() => {
    if (!liveConsultation || !(studio && account?.role === 'teacher') && !guestInbox) return
    let active = true
    const source = new EventSource(guestInbox?'/api/v1/guest/events':'/api/v1/events', { withCredentials: true })
    source.onopen = () => { if (active) setSyncState('connected') }
    source.onmessage = () => { if (active) reload() }
    source.onerror = () => { if (active) setSyncState('disconnected') }
    return () => { active = false; source.close() }
  }, [account?.role, guestInbox, reload, studio])

  const checkSession = useCallback(async () => {
    try {
      const {user} = await api<{user: Account | null}>('/session')
      setAccount(user)
      setSessionError('')
    } catch (error) {
      setSessionError(actionError(error))
    } finally {
      setReady(true)
    }
  }, [])
  useEffect(() => { if (liveConsultation) void checkSession() }, [checkSession])
  useConsultationSync({
    enabled:liveConsultation&&studio&&account?.role==='teacher',scope:`studio:${revision}`,
    read:()=>api<{cases:SupportCase[]}>('/cases'),
    receive:({cases})=>{setCases(cases);setCaseError('');setCaseReady(true);setSyncState('connected')},
    failed:error=>{
      if(error instanceof ApiError&&error.status===401){setAccount(null);setCases([]);setCaseReady(false)}
      else {setCaseError(actionError(error));setSyncState('disconnected')}
    },
  })
  useConsultationSync({
    enabled:liveConsultation&&guestInbox,scope:`guest:${revision}`,
    read:()=>api<{cases:SupportCase[]}>('/guest/cases'),
    receive:({cases})=>setGuest({cases,ready:true,error:''}),
    failed:error=>setGuest(previous=>({...previous,error:actionError(error)})),
  })
  async function signIn(email: string, password: string) {
    const {user} = await api<{user: Account}>('/session', 'POST', {email, password})
    setCases([])
    setCaseReady(false)
    setCaseError('')
    setSessionError('')
    setAccount(user)
    return user
  }
  async function signOut() {
    const registration=await navigator.serviceWorker?.getRegistration('/sw.js').catch(()=>undefined)
    const subscription=await registration?.pushManager.getSubscription().catch(()=>null)
    await api<void>('/session', 'DELETE', subscription ? {endpoint:subscription.endpoint}:undefined)
    if (registration) {
      const visible=await registration.getNotifications().catch(()=>[])
      visible.filter(notification=>notification.title==='ECHORICAL Studio').forEach(notification=>notification.close())
    }
    setCases([])
    setCaseReady(false)
    setCaseError('')
    setAccount(null)
  }
  return {account,ready,sessionError,checkSession,signIn,signOut,cases:studio?cases:guest.cases,caseReady:studio?caseReady:guest.ready,caseError:studio?caseError:guest.error,syncState,revision,reload}
}

export function useConsultationDetail(id: string | undefined, enabled: boolean, revision: number, onExpired: () => void, guest = false) {
  const [result, setResult] = useState<{id: string; item?: SupportCase; error?: string; missing?: boolean}>()
  useConsultationSync({
    enabled:Boolean(id)&&enabled,scope:`${guest}:${id}:${revision}`,
    read:()=>api<{item:SupportCase}>((guest?'/guest/cases/':'/cases/')+encodeURIComponent(id!)),
    receive:({item})=>setResult({id:id!,item}),
    failed:error=>{
      const unauthorized=error instanceof ApiError&&error.status===401
      const missing=error instanceof ApiError&&error.status===404
      const forbidden=error instanceof ApiError&&error.status===403
      if(!guest&&unauthorized)onExpired()
      setResult(previous=>!missing&&!unauthorized&&!forbidden&&previous?.id===id&&previous?.item ? previous :
        {id:id!,missing,error:actionError(error)})
    },
  })
  return result?.id === id ? result : undefined
}
