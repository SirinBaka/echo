type Target = {type:string;caseCode:string|null;appointmentId:string|null}

export function supportNotificationRoute(item:Target,teacher:boolean) {
  if (item.type.startsWith('URGENT_SUPPORT_')) {
    return teacher?'/teacher/support-queue'+(item.caseCode?'?q='+encodeURIComponent(item.caseCode):''):'/urgent-support'
  }
  if (teacher && item.type==='SUPPORT_FOLLOWUP_DUE') {
    return '/teacher/support-queue'+(item.caseCode?'?q='+encodeURIComponent(item.caseCode):'')
  }
  if (teacher && item.type==='SAFETY_REVIEW_REQUIRED') return '/teacher/safety'
}
