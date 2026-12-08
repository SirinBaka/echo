import type { Disclosure } from '../features/privacy/PrivacyDisclosure'
import type { CardAnswers, CardKind } from '../features/support-toolkit/cards'

export const statuses = {
  pending: 'Chưa tiếp nhận',
  accepted: 'Đã tiếp nhận',
  supporting: 'Đang hỗ trợ',
  responded: 'Đã phản hồi',
  directMeetingRequired: 'Cần trao đổi trực tiếp',
} as const
export type CaseStatus = keyof typeof statuses
export type Role = 'student' | 'teacher'
export const teacherName = 'Phòng Tư vấn Tâm lý Học đường'
export const demoWarning = 'Mọi chia sẻ của bạn được bảo mật và chỉ giáo viên tư vấn được phân quyền mới có thể tiếp nhận.'
export const moods = ['Rất buồn', 'Không ổn', 'Bình thường', 'Khá tốt', 'Rất vui'] as const
export type Mood = typeof moods[number]

export interface Message {
  id: string
  caseId: string
  senderRole: Role
  content: string
  createdAt: string
  isMock: boolean
  senderName?: string
  source?: 'studio' | 'inbox' | 'gmail'
  readAt?: string
  supportCard?: CardKind
  cardResponse?: {answers:CardAnswers;createdAt:string}
}
export interface SupportCase {
  id: string
  jarId: string
  queue?: 'consultation' | 'feedback' | 'positive' | 'connection'
  topic: string
  anonymity: string
  supportNeed: string
  status: CaseStatus
  createdAt: string
  updatedAt: string
  answers: { label: string; text: string }[]
  messages: Message[]
  history: { status: CaseStatus; date: string }[]
  note: string
  unread: boolean
  unreadCount?: number
  letterHasReply?: boolean
  hasMessages?: boolean
  canRead?: boolean
  pinned?: boolean
  waitingSince?: string | null
  lastMessageAt?: string | null
  privacy?: Disclosure
  postMood?: PostCounselingMood | null
}
export interface PostCounselingMood {
  mood: Mood
  note: string
  recordedAt: string
}
export interface MoodEntry { id: string; mood: Mood | null; date: string; note: string }
export interface JournalEntry extends MoodEntry { decoration: string }
export interface GardenPlant { id: string; species: number; growthStage: number; name?: string; plantedAt?: string }
export const appointmentStatuses = { pending: 'Chờ xác nhận', confirmed: 'Đã xác nhận', canceled: 'Đã hủy', rejected: 'Đã từ chối', in_progress: 'Đang trao đổi', completed: 'Đã hoàn thành', no_show: 'Không tham dự' } as const
export type AppointmentStatus = keyof typeof appointmentStatuses
export interface Appointment {
  id: string
  date: string
  time: string
  type: string
  status: AppointmentStatus
  startsAt?: string
  endsAt?: string
  code?: string
  teacher?: string
  slotId?: string
  hasProposal?: boolean
  holdUntil?: string
  endReason?: 'expired' | 'canceled' | null
  note: string
}

export const dateLabel = (value: string) => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(value.length === 10 ? value + 'T12:00:00' : value))
export const timeLabel = (value: string) => new Intl.DateTimeFormat('vi-VN', { timeStyle: 'short' }).format(new Date(value))
export function todayKey(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

export function emptyDemo() {
  return {
    cases: [] as SupportCase[],
    mood: null as MoodEntry | null,
    journal: [] as JournalEntry[],
    appointments: [] as Appointment[],
    plants: [] as GardenPlant[],
    decoration: 'stones',
    cards: [] as number[],
  }
}

export function initialDemo() {
  const createdAt = new Date(Date.now() - 86400000).toISOString()
  const topics = ['Áp lực học tập', 'Mối quan hệ bạn bè', 'Điều chưa kịp nói', 'Trao đổi về việc học', 'Kết nối với người đồng hành']
  const jarIds = ['talk', 'talk', 'talk', 'talk', 'support']
  const caseStatuses: CaseStatus[] = ['responded', 'supporting', 'pending', 'accepted', 'directMeetingRequired']
  const examples: Record<number, Array<[Role, string]>> = {
    0: [['teacher', 'Gửi em,\n\nCảm ơn em đã dành thời gian để viết về chuyện học. Khi nhiều việc dồn lại, đôi khi mình chỉ cần bắt đầu từ một việc nhỏ.\n\nNếu em muốn viết tiếp, em có thể kể về một điều ở trường đang chiếm nhiều suy nghĩ nhất của em. Chúng mình có thể bắt đầu từ đó.\n\nThân mến,\nPhòng Tư vấn Tâm lý Học đường']],
    1: [
      ['student', 'Em muốn thử viết ra cách mở đầu một cuộc trò chuyện với bạn.'],
      ['teacher', 'Em có thể bắt đầu bằng cách nói điều em quan sát được và cảm xúc của em khi chuyện đó xảy ra. Hãy dành chỗ cho bạn kể góc nhìn của mình nữa nhé.\n\nNếu viết ra trước giúp em thấy dễ hơn thì em có thể dùng lá thư này để thử vài câu. Em có quyền chọn lúc nào muốn trao đổi.'],
      ['student', 'Em muốn viết thử trước.'],
      ['teacher', 'Em có thể viết vài câu ngắn theo cách em hay nói. Khi đọc lại, hãy để ý xem câu đó có nói được điều em mong muốn hay chưa.'],
    ],
    3: [['teacher', 'Em có thể chọn một khung giờ phù hợp nếu muốn tiếp tục trao đổi.']],
  }
  const cases: SupportCase[] = topics.map((topic, index) => {
    const id = 'LTV-00' + (index + 1)
    const status = caseStatuses[index]
    const sampleDate = new Date(Date.now() - (index + 2) * 86400000).toISOString()
    const unread = index === 0 || index === 3
    const messages: Message[] = (examples[index] ?? []).map(([senderRole, content], position) => ({
      id: id + '-m' + (position + 1), caseId: id, senderRole, content, isMock: true,
      createdAt: new Date(new Date(sampleDate).getTime() + (position + 1) * 3600000).toISOString(),
      ...(senderRole === 'teacher' && !unread ? {readAt: createdAt} : {}),
    }))
    return {
      id, topic, status, jarId: jarIds[index], anonymity: jarIds[index] === 'talk' ? 'Ẩn danh' : 'Không áp dụng', supportNeed: index === 0 ? 'Mong muốn nhận được lời khuyên' : 'Mong muốn được phản hồi',
      createdAt: sampleDate, updatedAt: messages.at(-1)?.createdAt ?? sampleDate, history: [{status, date: sampleDate}], unread,
      waitingSince: index === 2 ? sampleDate : null,
      answers: [{label: 'Điều bạn muốn chia sẻ', text: 'Nội dung mẫu dùng để trải nghiệm quy trình hỗ trợ.'}], note: '',
      messages,
    }
  })
  return {...emptyDemo(),cases}
}
