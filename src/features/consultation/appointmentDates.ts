const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'})
export const vietnamDate=(date=new Date())=>day.format(date)

export function shiftDate(date:string, days:number) {
  const utc=new Date(date+'T00:00:00Z')
  utc.setUTCDate(utc.getUTCDate()+days)
  return utc.toISOString().slice(0,10)
}

export function mondayOf(date:string) {
  const weekday=new Date(date+'T00:00:00Z').getUTCDay()
  return shiftDate(date,-((weekday+6)%7))
}
