export const cardTitles = {
  breathing: 'Thở theo nhịp riêng',
  grounding: 'Chú ý điều quanh mình',
  stress: 'Mức căng thẳng tự báo cáo',
  reflection: 'Một lúc nhìn lại',
  resources: 'Tài nguyên hỗ trợ',
  appointment: 'Hướng dẫn đặt lịch',
  assessment_before: 'Trước khi trao đổi',
  assessment_after: 'Một khoảnh khắc để nhìn lại',
} as const
export type CardKind = keyof typeof cardTitles
export type CardAnswers = {
  stress?:number; relief?:number; heard?:boolean; continueLater?:boolean; goal?:string
}
