import { useEffect, useState } from 'react'
import { articles } from '../data/articles'
import { postcards } from '../data/jars'
import { api,liveConsultation } from './consultationApi'

type PageCopy={title:string;description:string;body?:string}
export type SiteContent={articles:typeof articles;postcards:Array<(typeof postcards)[number]&{slug:string}>;pages:Record<string,PageCopy>;community:{text:string}[]}
const defaults:SiteContent={articles,postcards:postcards.map((card,i)=>({...card,slug:String(i)})),pages:{},community:[]}
let current=defaults
let pending:Promise<SiteContent>|undefined
export function useSiteContent() {
  const [value,setValue]=useState(current)
  useEffect(()=>{
    if(!liveConsultation) return
    let active=true
    pending??=api<SiteContent>('/content').then(result=>(current=result)).finally(()=>{pending=undefined})
    void pending.then(result=>{if(active)setValue(result)}).catch(()=>{})
    return ()=>{active=false}
  },[])
  return value
}
