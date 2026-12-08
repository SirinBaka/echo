import { createContext, useContext, useRef, useState, type ReactNode } from 'react'
import { emptyDemo, initialDemo, type Appointment, type AppointmentStatus, type CaseStatus, type JournalEntry, type Mood, type Role, type SupportCase } from '../data/demo'
import { api, ensureGuestSession, liveConsultation } from './consultationApi'
import { usePersonalState } from './personalState'
import { useConsultation } from './useConsultation'
import type { DisclosureInput } from '../features/privacy/PrivacyDisclosure'

type CaseDraft = Pick<SupportCase, 'jarId' | 'topic' | 'anonymity' | 'supportNeed' | 'answers'>
const stamp = () => new Date().toISOString()
const uuid = () => globalThis.crypto.randomUUID()

function useDemoStore() {
  const [data, setData] = useState(liveConsultation?emptyDemo:initialDemo)
  const sequence = useRef(6)
  const consultation = useConsultation()
  const personal=usePersonalState()

  async function createCase(draft: CaseDraft, values: Record<string,string>, key: string, privacy?:DisclosureInput) {
    if (liveConsultation) {
      await ensureGuestSession()
      const {id} = await api<{id:string}>('/guest/cases','POST',{jarId:draft.jarId,values,key,privacy})
      consultation.reload()
      return id
    }
    const id = 'LTV-' + String(sequence.current++).padStart(3,'0')
    const createdAt = stamp()
    const item: SupportCase = {...draft,id,status:'pending',createdAt,updatedAt:createdAt,history:[{status:'pending',date:createdAt}],messages:[],note:'',unread:false,
      waitingSince:draft.anonymity==='Ẩn danh'?createdAt:null}
    setData(current=>({...current,cases:[item,...current.cases]}))
    return id
  }

  async function updateCase(id: string, status?: CaseStatus, note?: string) {
    if (liveConsultation) {
      await api<void>('/cases/'+encodeURIComponent(id),'PATCH',{status,note})
      consultation.reload()
      return
    }
    const date=stamp()
    setData(current=>({...current,cases:current.cases.map(item=>item.id!==id?item:{
      ...item,note:note??item.note,updatedAt:date,
      ...(status && status!==item.status?{status,history:[...item.history,{status,date}]}:{}),
    })}))
  }

  async function sendMessage(id: string, senderRole: Role, content: string, status: CaseStatus | undefined, key: string) {
    if (liveConsultation) {
      const prefix = senderRole==='teacher' ? '/cases/' : '/guest/cases/'
      await api<void>(prefix+encodeURIComponent(id)+'/messages','POST',{content,status,key})
      consultation.reload()
      return
    }
    const createdAt=stamp()
    const message={id:uuid(),caseId:id,senderRole,content,createdAt,isMock:true}
    const teacher=senderRole==='teacher'
    setData(current=>({...current,cases:current.cases.map(item=>item.id!==id?item:{
      ...item,messages:[...item.messages,message],unread:teacher||item.unread,updatedAt:createdAt,
      waitingSince:teacher?null:item.waitingSince??(item.anonymity==='Ẩn danh'?createdAt:null),
      ...(status && status!==item.status?{status,history:[...item.history,{status,date:createdAt}]}:{}),
    })}))
  }

  async function readCase(id: string, messageId: string) {
    if (liveConsultation) {
      await api<void>('/guest/cases/'+encodeURIComponent(id)+'/read','POST',{messageId})
      consultation.reload()
      return
    }
    const readAt=stamp()
    setData(current=>({...current,cases:current.cases.map(item=>{
      if (item.id!==id || !item.unread) return item
      const index=item.messages.findIndex(message=>message.id===messageId)
      const messages=item.messages.map((message,position)=>
        position<=index && message.senderRole==='teacher' && !message.readAt?{...message,readAt}:message)
      return {...item,messages,unread:messages.some(message=>message.senderRole==='teacher'&&!message.readAt)}
    })}))
  }

  async function recordCaseMood(id: string, mood: Mood, note = '') {
    if (liveConsultation) {
      await api<void>('/guest/cases/'+encodeURIComponent(id)+'/post-mood','POST',{mood,note})
      personal.change({action:'mood',mood})
      consultation.reload()
      return
    }
    const recordedAt=stamp()
    setData(current=>({
      ...current,
      mood: {id: uuid(), mood, date: recordedAt, note: ''},
      cases: current.cases.map(item=>item.id!==id?item:{...item,postMood:{mood,note,recordedAt}}),
    }))
  }

  function setAppointment(draft: Omit<Appointment, 'id' | 'status'>) {
    const item: Appointment = {...draft, id: uuid(), status: 'pending'}
    setData(current => ({...current, appointments: [item, ...current.appointments]}))
    return item.id
  }
  function updateAppointment(id: string, status: AppointmentStatus) {
    setData(current => ({...current, appointments: current.appointments.map(item => item.id === id ? {...item, status} : item)}))
  }
  return {
    ...data, ...(liveConsultation?personal:{error:'',busy:false}), savedCards:liveConsultation?personal.cards:data.cards.map(String), cases: liveConsultation ? consultation.cases : data.cases, consultation, createCase, updateCase, sendMessage, readCase, recordCaseMood, setAppointment, updateAppointment,
    recordMood: (mood: Mood) => liveConsultation?personal.change({action:'mood',mood}):setData(current => ({...current, mood: {id: uuid(), mood, date: stamp(), note: ''}})),
    saveJournal: (entry: JournalEntry) => liveConsultation?personal.change({action:'saveJournal',...entry}):setData(current => ({...current, journal: [entry, ...current.journal.filter(item => item.id !== entry.id)]})),
    deleteJournal: (id: string) => liveConsultation?personal.change({action:'deleteJournal',id}):setData(current => ({...current, journal: current.journal.filter(item => item.id !== id)})),
    plant: (species: number, name = '', id = uuid()) => liveConsultation?personal.change({action:'plant',id,species,name}):setData(current => current.plants.length >= 6 ? current : {...current, plants: [...current.plants, {id, species, growthStage: 0, name, plantedAt: stamp()}]}),
    renamePlant: (id: string, name: string) => liveConsultation?personal.change({action:'renamePlant',id,name}):setData(current=>({...current,plants:current.plants.map(item=>item.id===id?{...item,name}:item)})),
    removePlant: (id: string) => liveConsultation?personal.change({action:'removePlant',id}):setData(current=>({...current,plants:current.plants.filter(item=>item.id!==id)})),
    water: (id: string) => liveConsultation?personal.change({action:'water',id}):setData(current => ({...current, plants: current.plants.map(plant => plant.id === id ? {...plant, growthStage: Math.min(3, plant.growthStage + 1)} : plant)})),
    decorate: () => liveConsultation?personal.change({action:'decorate',decoration:personal.decoration==='stones'?'pots':'stones'}):setData(current => ({...current, decoration: current.decoration === 'stones' ? 'pots' : 'stones'})),
    resetGarden: () => liveConsultation?personal.change({action:'resetGarden'}):setData(current => ({...current, plants: [], decoration: 'stones'})),
    saveCard: (id: string, saved:boolean) => liveConsultation?personal.change({action:'card',card:id,saved}):setData(current => ({...current, cards:saved?[...current.cards,Number(id)]:current.cards.filter(card => card !== Number(id))})),
    reset: () => { setData(initialDemo()); sequence.current = 6 },
  }
}
const DemoContext = createContext<ReturnType<typeof useDemoStore> | null>(null)
export function DemoProvider({children}: {children: ReactNode}) {
  const store = useDemoStore()
  return <DemoContext.Provider value={store}>{children}</DemoContext.Provider>
}
export function useDemo() {
  const store = useContext(DemoContext)
  if (!store) throw new Error('DemoProvider is required')
  return store
}
