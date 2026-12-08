import type { Message, SupportCase } from '../../data/demo'

export const envelopeVariants = ['sage', 'rose', 'sand', 'ivory', 'blue'] as const
export type EnvelopeVariant = typeof envelopeVariants[number]
export type EnvelopeState = 'sealed' | 'read' | 'waiting'

export function countUnreadLetters(item: SupportCase) {
  return item.unreadCount ?? (item.unread ? item.messages.filter(message => message.senderRole === 'teacher' && !message.readAt).length : 0)
}

export function letterAppearance(item: SupportCase): {variant: EnvelopeVariant; state: EnvelopeState} {
  const seed = Number(item.id.replace(/^LTV-/, '')) || 1
  const variant = envelopeVariants[(Math.max(1, seed) - 1) % envelopeVariants.length]
  const state = item.unread ? 'sealed' : (item.letterHasReply ?? item.messages.some(message => message.senderRole === 'teacher')) ? 'read' : 'waiting'
  return {variant, state}
}

export function lastLetterDate(item: SupportCase) {
  return item.lastMessageAt ?? item.messages.at(-1)?.createdAt ?? item.createdAt
}

export function currentLetter(messages: Message[]) {
  return [...messages].reverse().find(message => message.senderRole === 'teacher') ?? messages.at(-1)
}
